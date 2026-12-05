/**
 * Steered Lyric Playhead Clock (NeoTunes LyricClock architecture).
 * - Smoothly advances at 60/120fps via requestAnimationFrame
 * - Dates readings by sample time and steers gently toward the true playhead
 * - Never steps words backwards unless an explicit seek discontinuity occurs
 */

const OUTLIER_MS = 380;
const CORRECTION_MS = 220;
const LOST_MS = 2500;
const GLIDE_FROM_MS = 450;
const GLIDE_MAX_MS = 1400;
const GLIDE_MS = 240;
const MAX_SLEW = 0.25;
const MAX_SLOW = 0.5;
const RATE_WINDOW_MS = 8000;
const MIN_RATE_SPAN_MS = 1500;
const MIN_RATE = 0.45;
const MAX_RATE = 2.05;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export class LyricClock {
  public displayedMs: number;
  private lastNowMs = Number.NaN;
  private lastReportMs = Number.MIN_SAFE_INTEGER;
  private lastSampledAtMs = Number.NaN;
  private heldAtMs = Number.NEGATIVE_INFINITY;
  private lastDiscontinuity: number | null = null;
  private jumpPending = false;
  private anchorAtMs = Number.NaN;
  private anchorMs = 0;
  private rate = 1;
  private historyAt: number[] = [];
  private historyMs: number[] = [];
  private rateSettled = false;
  private suspectAtMs = Number.NaN;
  private suspectMs = 0;
  private rejections = 0;
  private glideStartMs = Number.NaN;
  private glideOffsetMs = 0;

  constructor(startMs = 0) {
    this.displayedMs = startMs;
  }

  public restart(): void {
    this.lastNowMs = Number.NaN;
    this.jumpPending = false;
    this.glideStartMs = Number.NaN;
    this.suspectAtMs = Number.NaN;
    this.rejections = 0;
  }

  public hold(positionMs: number, nowMs: number): void {
    this.restart();
    this.displayedMs = positionMs;
    this.heldAtMs = nowMs;
  }

  public frame(nowMs: number, reportedMs: number, sampledAtMs: number, discontinuity: number): number {
    const first = Number.isNaN(this.lastNowMs);
    if (discontinuity !== this.lastDiscontinuity) {
      if (this.lastDiscontinuity !== null && !first) this.jumpPending = true;
      this.lastDiscontinuity = discontinuity;
    }

    const isNew = reportedMs !== this.lastReportMs || (!Number.isNaN(sampledAtMs) && sampledAtMs !== this.lastSampledAtMs);
    this.lastReportMs = reportedMs;
    this.lastSampledAtMs = sampledAtMs;

    if (first) {
      this.lastNowMs = nowMs;
      const takenAt = Number.isNaN(sampledAtMs) || sampledAtMs <= this.heldAtMs ? nowMs : Math.min(sampledAtMs, nowMs);
      this.anchor(takenAt, reportedMs);
      this.displayedMs = this.targetAt(nowMs);
      return Math.trunc(this.displayedMs);
    }

    const dt = Math.max(0, nowMs - this.lastNowMs);
    this.lastNowMs = nowMs;
    this.advance(nowMs, dt);

    if (isNew) {
      const takenAt = Number.isNaN(sampledAtMs) ? nowMs : Math.min(sampledAtMs, nowMs);
      if (takenAt >= this.anchorAtMs || this.jumpPending) {
        this.take(nowMs, takenAt, reportedMs);
      }
    }

    return Math.trunc(this.displayedMs);
  }

  private targetAt(nowMs: number): number {
    if (Number.isNaN(this.anchorAtMs)) return this.displayedMs;
    return Math.max(0, this.anchorMs + Math.max(0, nowMs - this.anchorAtMs) * this.rate);
  }

  private anchor(atMs: number, posMs: number, continues = false): void {
    this.anchorAtMs = atMs;
    this.anchorMs = posMs;
    if (!continues) {
      this.historyAt = [];
      this.historyMs = [];
    }
    if (this.historyAt.length >= 16) {
      this.historyAt.shift();
      this.historyMs.shift();
    }
    this.historyAt.push(atMs);
    this.historyMs.push(posMs);

    if (this.historyAt.length >= 2) {
      const newest = this.historyAt.length - 1;
      let oldest = 0;
      while (oldest < newest && this.historyAt[newest]! - this.historyAt[oldest]! > RATE_WINDOW_MS) oldest++;
      const span = this.historyAt[newest]! - this.historyAt[oldest]!;
      if (span >= MIN_RATE_SPAN_MS) {
        this.rate = clamp((this.historyMs[newest]! - this.historyMs[oldest]!) / span, MIN_RATE, MAX_RATE);
        this.rateSettled = true;
      }
    }
  }

  private take(nowMs: number, takenAt: number, reportedMs: number): void {
    if (this.jumpPending) {
      this.jumpPending = false;
      this.suspectAtMs = Number.NaN;
      this.rejections = 0;
      this.anchor(takenAt, reportedMs);
      const offset = this.displayedMs - this.targetAt(nowMs);
      if (Math.abs(offset) > GLIDE_MAX_MS) {
        this.displayedMs = this.targetAt(nowMs);
        this.glideStartMs = Number.NaN;
      } else {
        this.glideStartMs = nowMs;
        this.glideOffsetMs = offset;
      }
      return;
    }

    const elapsed = takenAt - this.anchorAtMs;
    const tol = OUTLIER_MS + Math.abs(elapsed) * (this.rateSettled ? 0.08 : 0.25);
    if (Math.abs(reportedMs - (this.anchorMs + elapsed * this.rate)) <= tol) {
      this.suspectAtMs = Number.NaN;
      this.rejections = 0;
      this.anchor(takenAt, reportedMs, true);
      return;
    }

    this.rejections++;
    if (this.rejections > 3) {
      this.suspectAtMs = Number.NaN;
      this.rejections = 0;
      this.anchor(takenAt, reportedMs);
    } else if (!Number.isNaN(this.suspectAtMs)) {
      const since = takenAt - this.suspectAtMs;
      if (since >= 0 && Math.abs(reportedMs - (this.suspectMs + since * this.rate)) <= tol) {
        this.anchor(this.suspectAtMs, this.suspectMs);
        this.anchor(takenAt, reportedMs, true);
        this.suspectAtMs = Number.NaN;
        this.rejections = 0;
      }
    } else {
      this.suspectAtMs = takenAt;
      this.suspectMs = reportedMs;
    }
  }

  private advance(nowMs: number, dt: number): void {
    const target = this.targetAt(nowMs);
    const step = dt * this.rate;
    const error = target - (this.displayedMs + step);

    if (!Number.isNaN(this.glideStartMs)) {
      const p = (nowMs - this.glideStartMs) / GLIDE_MS;
      if (p >= 1) {
        this.displayedMs = target;
        this.glideStartMs = Number.NaN;
      } else {
        this.displayedMs = target + this.glideOffsetMs * (1 - smoothstep(p));
      }
    } else if (Math.abs(error) >= LOST_MS) {
      this.displayedMs = target;
    } else if (error >= GLIDE_FROM_MS) {
      this.glideStartMs = nowMs - dt;
      this.glideOffsetMs = this.displayedMs - (target - step);
      this.displayedMs = target + this.glideOffsetMs * (1 - smoothstep(dt / GLIDE_MS));
    } else {
      const closing = error * (dt / (dt + CORRECTION_MS));
      this.displayedMs += step + clamp(closing, -MAX_SLOW * step, MAX_SLEW * step);
    }
  }
}

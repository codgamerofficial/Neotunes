'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSettingsStore } from '@/store/settings-store';

type Rgb = [number, number, number];
const GRID = 4;
const FRAME_MS = 1000 / 30;
const FADE_MS = 1200;
const FALLBACK: Rgb[] = Array.from({ length: GRID * GRID }, () => [36, 36, 42]);
const paletteCache = new Map<string, Rgb[]>();

function shapeCell([r, g, b]: Rgb): Rgb {
  const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const sat = [r, g, b].map((v) => gray + (v - gray) * 1.32) as Rgb;
  const lum = gray / 255;
  const k = lum > 0.38 ? 0.38 / lum : 1;
  return sat.map((v) => Math.round(Math.min(255, Math.max(0, v * k)))) as Rgb;
}

function sampleArtworkCells(url: string): Promise<Rgb[]> {
  const cached = paletteCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.src = url;
    img.onload = () => {
      try {
        const side = GRID * 3;
        const canvas = document.createElement('canvas');
        canvas.width = side;
        canvas.height = side;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return reject(new Error('No 2d ctx'));
        ctx.drawImage(img, 0, 0, side, side);
        const { data } = ctx.getImageData(0, 0, side, side);
        const cells: Rgb[] = [];
        for (let row = 0; row < GRID; row++) {
          for (let col = 0; col < GRID; col++) {
            const sum: Rgb = [0, 0, 0];
            for (let y = row * 3; y < row * 3 + 3; y++) {
              for (let x = col * 3; x < col * 3 + 3; x++) {
                const i = (y * side + x) * 4;
                sum[0] += data[i] || 0;
                sum[1] += data[i + 1] || 0;
                sum[2] += data[i + 2] || 0;
              }
            }
            cells.push(shapeCell(sum.map((v) => v / 9) as Rgb));
          }
        }
        paletteCache.set(url, cells);
        resolve(cells);
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = reject;
  });
}

const BLOBS = Array.from({ length: GRID * GRID }, (_, i) => {
  const row = Math.floor(i / GRID);
  const col = i % GRID;
  const spread = (n: number) => -0.1 + ((n + 0.5) / GRID) * 1.2;
  const seed = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return {
    x: spread(GRID - 1 - row),
    y: spread(col),
    phase: [seed(1), seed(2), seed(3)].map((v) => v * Math.PI * 2) as [number, number, number],
    speed: [0.07 + seed(4) * 0.06, 0.06 + seed(5) * 0.06, 0.05 + seed(6) * 0.04] as [number, number, number],
  };
});

function blobsAt(sec: number): [number, number, number][] {
  return BLOBS.map(({ x, y, phase: [px, py, pr], speed: [sx, sy, sr] }) => [
    x + 0.16 * Math.sin(sec * sx + px),
    y + 0.2 * Math.cos(sec * sy + py),
    0.62 * (0.85 + 0.2 * Math.sin(sec * sr + pr)),
  ]);
}

function mixCells(from: Rgb[], to: Rgb[], k: number): Rgb[] {
  return to.map((c, i) => c.map((v, j) => from[i]![j]! + (v - from[i]![j]!) * k) as Rgb);
}

function avgCells(cells: Rgb[]): Rgb {
  const sum = cells.reduce<Rgb>((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]);
  return sum.map((v) => v / cells.length) as Rgb;
}

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform vec3 uBase;
uniform vec3 uCol[${GRID * GRID}];
uniform vec3 uBlob[${GRID * GRID}];
uniform float uFrame;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031 + uFrame * 0.0137);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float side = max(uRes.x, uRes.y);
  vec3 sum = pow(uBase, vec3(2.2)) * 0.35;
  float weight = 0.35;
  for (int i = 0; i < ${GRID * GRID}; i++) {
    float d = distance(px, uBlob[i].xy * uRes) / (uBlob[i].z * side);
    float w = exp(-4.0 * d * d);
    sum += pow(uCol[i], vec3(2.2)) * w;
    weight += w;
  }
  vec3 color = pow(sum / weight, vec3(1.0 / 2.2));
  color += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 17.0) - 1.0) / 255.0;
  gl_FragColor = vec4(color, 1.0);
}`;

interface Renderer {
  draw: (cells: Rgb[], sec: number) => void;
  dispose: () => void;
}

function createWebglRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const v = compile(gl.VERTEX_SHADER, VERTEX);
  const f = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!v || !f) return null;

  const prog = gl.createProgram()!;
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uBase = gl.getUniformLocation(prog, 'uBase');
  const uCol = gl.getUniformLocation(prog, 'uCol');
  const uBlob = gl.getUniformLocation(prog, 'uBlob');
  const uFrame = gl.getUniformLocation(prog, 'uFrame');
  let frame = 0;

  return {
    draw(cells, sec) {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      gl.uniform3fv(uBase, avgCells(cells).map((x) => x / 255));
      gl.uniform3fv(uCol, cells.flatMap((c) => c.map((x) => x / 255)));
      gl.uniform3fv(uBlob, blobsAt(sec).flat());
      gl.uniform1f(uFrame, (frame = (frame + 1) % 1024));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(v);
      gl.deleteShader(f);
    },
  };
}

function create2dRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const W = 64;
  const H = 40;
  canvas.width = W;
  canvas.height = H;
  const css = ([r, g, b]: Rgb, a: number) => `rgb(${r | 0} ${g | 0} ${b | 0} / ${a})`;

  return {
    draw(cells, sec) {
      ctx.fillStyle = css(avgCells(cells), 1);
      ctx.fillRect(0, 0, W, H);
      const side = Math.max(W, H);
      blobsAt(sec).forEach(([bx, by, reach], i) => {
        const grad = ctx.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, reach * side);
        const col = cells[i]!;
        grad.addColorStop(0, css(col, 0.9));
        grad.addColorStop(0.55, css(col, 0.35));
        grad.addColorStop(1, css(col, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      });
    },
    dispose() {},
  };
}

export default function MeshBackdrop({
  artworkUrl,
  playing,
  className = '',
}: {
  artworkUrl: string | null;
  playing: boolean;
  className?: string;
}) {
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback2d, setFallback2d] = useState(false);
  const stateRef = useRef({
    from: FALLBACK,
    to: FALLBACK,
    fadeStart: -Infinity,
    seconds: 0,
    wake: () => {},
  });

function seededPaletteCells(seedStr: string): Rgb[] {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const baseHue = Math.abs(h) % 360;
  return Array.from({ length: GRID * GRID }, (_, idx) => {
    const hue = ((baseHue + idx * 19) % 360) / 360;
    const s = 0.55;
    const l = 0.24 + (idx % 4) * 0.04;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t: number) => {
      const n = (t + 1) % 1;
      if (n < 1 / 6) return p + (q - p) * 6 * n;
      if (n < 1 / 2) return q;
      if (n < 2 / 3) return p + (q - p) * (2 / 3 - n) * 6;
      return p;
    };
    return [
      Math.round(f(hue + 1 / 3) * 255),
      Math.round(f(hue) * 255),
      Math.round(f(hue - 1 / 3) * 255),
    ] as Rgb;
  });
}

  useEffect(() => {
    if (!artworkUrl) return;
    let alive = true;
    sampleArtworkCells(artworkUrl)
      .catch(() => seededPaletteCells(artworkUrl))
      .then((cells) => {
        if (!alive || !cells) return;
        const s = stateRef.current;
        const now = performance.now();
        s.from = s.fadeStart === -Infinity ? cells : mixCells(s.from, s.to, Math.min(1, (now - s.fadeStart) / FADE_MS));
        s.to = cells;
        s.fadeStart = now;
        s.wake();
      });
    return () => {
      alive = false;
    };
  }, [artworkUrl]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const renderer = fallback2d ? create2dRenderer(el) : createWebglRenderer(el);
    if (!renderer) {
      if (!fallback2d) setFallback2d(true);
      return;
    }

    const s = stateRef.current;
    let raf = 0;
    let last = performance.now();
    let drawn = -Infinity;
    const animate = playing && !reduceMotion;

    const tick = (now: number) => {
      raf = 0;
      if (document.hidden) return;
      const dt = (now - last) / 1000;
      last = now;
      if (animate) s.seconds += Math.min(dt, 0.1);
      const fadeProgress = s.fadeStart === -Infinity ? 1 : Math.min(1, (now - s.fadeStart) / FADE_MS);
      const fading = fadeProgress < 1;

      if (now - drawn >= FRAME_MS - 1 || drawn === -Infinity) {
        drawn = now;
        const cells = fading ? mixCells(s.from, s.to, fadeProgress) : s.to;
        renderer.draw(cells, s.seconds);
      }

      if (animate || fading) {
        raf = requestAnimationFrame(tick);
      }
    };

    s.wake = () => {
      if (!raf && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const onResize = () => {
      drawn = -Infinity;
      s.wake();
    };
    window.addEventListener('resize', onResize, { passive: true });
    s.wake();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      s.wake = () => {};
      renderer.dispose();
    };
  }, [playing, reduceMotion, fallback2d]);

  return (
    <div className={`absolute inset-0 -z-10 overflow-hidden bg-[#141418] ${className}`}>
      <canvas ref={canvasRef} className="block w-full h-full" />
      {artworkUrl && !reduceMotion && (
        <img
          src={artworkUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-[96px] saturate-[180%] opacity-55 pointer-events-none transition-opacity duration-700"
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.58) 100%)',
        }}
      />
    </div>
  );
}

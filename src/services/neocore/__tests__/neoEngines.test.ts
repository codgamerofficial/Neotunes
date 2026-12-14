import { describe, expect, it } from 'vitest';
import { pickBestMatch, scoreCandidate } from '../trackMatcher';
import {
  buildManualEqCurve,
  buildTonePadEqCurve,
  computeCurveResponseDb,
  matchEqPreset,
} from '../equalizerCurve';
import {
  estimateTrackMixProfile,
  formatCamelot,
  harmonicCompatibility,
  planDjTransition,
} from '../automixAnalyzer';
import {
  detectTimingKind,
  parseLrcLyrics,
  parseTtmlLyrics,
  withInstrumentalGaps,
} from '../lyricsParser';
import { LyricClock } from '../lyricClock';
import {
  computeKineticFrame,
  ensureLineWords,
  getWordAccentGlyph,
} from '../kineticLyricsEngine';

describe('NeoTunes TrackMatcher', () => {
  it('prefers exact version match and rejects slowed/karaoke takes for original target', () => {
    const picked = pickBestMatch(
      [
        { title: 'Kesariya (Slowed + Reverb)', artist: 'Pritam, Arijit Singh', durationSec: 280, album: null },
        { title: 'Kesariya (Karaoke Version)', artist: 'Pritam', durationSec: 268, album: null },
        { title: 'Kesariya', artist: 'Pritam, Arijit Singh', durationSec: 268, album: 'Brahmastra' },
      ],
      { title: 'Kesariya', artist: 'Arijit Singh', durationSec: 268, album: 'Brahmastra' }
    );
    expect(picked?.title).toBe('Kesariya');
    expect(picked?.album).toBe('Brahmastra');
  });

  it('rejects candidates whose duration drifts beyond tolerance', () => {
    const score = scoreCandidate(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 390, album: 'After Hours' },
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200, album: 'After Hours' }
    );
    expect(score).toBeNull();
  });
});

describe('NeoTunes EqualizerCurve & Tone Pad', () => {
  it('computes asymmetric tone tilt with negative preamp trim', () => {
    const curve = buildTonePadEqCurve(-4, 2, true);
    expect(curve.gainsDb).toHaveLength(10);
    expect(curve.gainsDb[7]).toBeCloseTo(4.8, 2); // Warm boost on lows
    expect(curve.gainsDb[9]).toBeCloseTo(-4.8, 2);
    expect(curve.preampDb).toBeLessThan(0);
    expect(computeCurveResponseDb(curve.gainsDb, curve.qs, 80)).toBeGreaterThan(2);
  });

  it('matches known preset ids and falls back to custom', () => {
    expect(matchEqPreset([0, 0, 0, 0, 0, 0, 0])).toBe('flat');
    expect(matchEqPreset([6, 4, 1.5, 0, 0, 0, 0])).toBe('bass_boost');
    expect(matchEqPreset([2, 1, -1, 0, 3, 2, 1])).toBe('custom');
    expect(buildManualEqCurve([6, 4, 1.5, 0, 0, 0, 0]).gainsDb[0]).toBe(6);
  });
});

describe('NeoTunes Clean-Room AutoMix Analyzer', () => {
  it('scores Camelot compatibility and builds beat-matched transition plan', () => {
    expect(harmonicCompatibility({ num: 8, letter: 'A' }, { num: 8, letter: 'A' })).toBe(1.0);
    expect(harmonicCompatibility({ num: 8, letter: 'A' }, { num: 9, letter: 'A' })).toBe(0.88);
    expect(formatCamelot({ num: 8, letter: 'B' })).toBe('8B');

    const a = estimateTrackMixProfile('trk_house_a', 210, 'electronic house');
    const b = estimateTrackMixProfile('trk_house_b', 205, 'dance club');
    const plan = planDjTransition(a, b, 'smart_dj', 6, 210);
    expect(plan.style).toBe('smart_dj');
    expect(plan.overlapSec).toBe(6);
    expect(plan.tempoRatio).toBeGreaterThanOrEqual(0.92);
    expect(plan.tempoRatio).toBeLessThanOrEqual(1.08);
  });
});

describe('NeoTunes SyllaSync Lyrics & Clock', () => {
  it('parses Enhanced LRC syllable timings and inserts instrumental gaps', () => {
    const raw = [
      '[00:08.00]<00:08.00>Hello <00:08.50>world',
      '[00:19.00]<00:19.00>Back <00:19.40>again',
    ].join('\n');
    const parsed = parseLrcLyrics(raw);
    expect(detectTimingKind(parsed)).toBe('syllable');
    expect(parsed[0]?.words.map((w) => w.text)).toEqual(['Hello', 'world']);
    const withGaps = withInstrumentalGaps(parsed);
    expect(withGaps.some((l) => l.isGap)).toBe(true);
  });

  it('parses TTML backing vocals and steers LyricClock monotonically without stepping back', () => {
    const ttml = `<tt><body><div><p begin="00:05.000" end="00:08.000"><span begin="00:05.000" end="00:06.000">Lead</span></p></div></body></tt>`;
    const lines = parseTtmlLyrics(ttml);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.words[0]?.text).toBe('Lead');

    const clock = new LyricClock(1000);
    const f1 = clock.frame(1000, 1000, 1000, 0);
    const f2 = clock.frame(1050, 1045, 1045, 0);
    expect(f2).toBeGreaterThanOrEqual(f1);
  });

  it('applies LRC [offset:] shifts and detects unsynced TTML timing as plain', () => {
    const lrcWithOffset = '[offset:1000]\n[00:10.00]Line One\n[00:15.00]Line Two';
    const shifted = parseLrcLyrics(lrcWithOffset);
    expect(shifted[0]?.timeMs).toBe(9000);
    expect(shifted[1]?.timeMs).toBe(14000);
    expect(detectTimingKind(shifted)).toBe('line');

    const unsyncedTtml = `<tt lrc:timing="None"><body><div><p>Hridoy onek kotha bole</p><p>Maney na</p></div></body></tt>`;
    const plainLines = parseTtmlLyrics(unsyncedTtml);
    expect(plainLines).toHaveLength(2);
    expect(detectTimingKind(plainLines)).toBe('plain');
  });

  it('synthesizes prosody-weighted word timings and computes kinetic hero clusters with contextual glyphs', () => {
    const lineSynced = parseLrcLyrics('[00:05.00]I feel it coming home tonight\n[00:09.00]You set me free');
    const enriched = ensureLineWords(lineSynced, 'line');
    expect(enriched[0]?.words.length).toBe(6);
    expect(enriched[0]?.words[0]?.text).toBe('I');
    expect(enriched[0]?.words[5]?.text).toBe('tonight');

    const homeWord = enriched[0]?.words[4];
    expect(homeWord).toBeDefined();
    const frame = computeKineticFrame(enriched, (homeWord?.startMs ?? 5000) + 20, {
      showEmojis: true,
      timingKind: 'line',
    });
    expect(frame.hasLyrics).toBe(true);
    expect(frame.heroWord?.text).toBe('home');
    expect(frame.heroWord?.glyph).toBe('🏠');
    expect(frame.prevWords.length).toBeGreaterThan(0);
    expect(frame.upcomingLines).toContain('You set me free');
    expect(getWordAccentGlyph('love,')).toBe('♥');
    expect(getWordAccentGlyph('glove')).toBeNull();
    expect(getWordAccentGlyph('ভালোবাসা!')).toBe('♥');
    expect(getWordAccentGlyph('दिल')).toBe('❤️');
  });

  it('handles Bengali and Hindi Unicode syllable weighting cleanly across instrumental gaps and line transitions', () => {
    const indicLines = parseLrcLyrics('[00:08.00]ফুলে কাঁটা সয় যদি\n[00:12.00]মনে কেন সয় না\n[00:20.00]बेसबर हैं दिल की सारी ख्वाहिशें');
    const enriched = ensureLineWords(indicLines, 'line');
    expect(enriched[0]?.words.map((w) => w.text)).toEqual(['ফুলে', 'কাঁটা', 'সয়', 'যদি']);

    const introGap = computeKineticFrame(enriched, 2500, { timingKind: 'line' });
    expect(introGap.isInstrumentalGap).toBe(true);
    expect(introGap.upcomingLines).toEqual(['ফুলে কাঁটা সয় যদি', 'মনে কেন সয় না']);

    const secondLineStart = enriched[1]?.words[0]?.startMs ?? 12000;
    const activeFrame = computeKineticFrame(enriched, secondLineStart + 10, { timingKind: 'line' });
    expect(activeFrame.isInstrumentalGap).toBe(false);
    expect(activeFrame.prevLineText).toBe('ফুলে কাঁটা সয় যদি');
    expect(activeFrame.upcomingLines).toEqual(['মনে কেন সয় না', 'बेसबर हैं दिल की सारी ख्वाहिशें'].slice(1));
  });
});

import { describe, it, expect } from 'vitest';
import { isCleanOriginalAudioMatch } from '../services/jiosaavn';
import { checkCleanTrackMatch } from '../services/openAudioResolvers';

describe('strict audio identity matching (zero wrong songs)', () => {
  it('rejects surname-only collision: Sagar Ghosh vs Japamala Ghosh', () => {
    expect(
      isCleanOriginalAudioMatch('Aam Pata Jora Jora', 'Sagar Ghosh', 'Aam Pata Jora Jora', 'Japamala Ghosh', {
        expectedDurationSec: 168,
        candDurationSec: 215,
      })
    ).toBe(false);

    // Even WITHOUT duration info, surname-only ("Ghosh") must be rejected!
    expect(
      isCleanOriginalAudioMatch('Aam Pata Jora Jora', 'Sagar Ghosh', 'Aam Pata Jora Jora', 'Japamala Ghosh')
    ).toBe(false);

    expect(
      checkCleanTrackMatch('Aam Pata Jora Jora', 'Sagar Ghosh', 'Aam Pata Jora Jora', 'Japamala Ghosh', {
        expectedDurationSec: 168,
        candDurationSec: 215,
      })
    ).toBe(-1);
  });

  it('rejects wrong artist even with 100% exact title match', () => {
    expect(
      isCleanOriginalAudioMatch('Aam Pata Jora Jora', 'Sagar Ghosh', 'Aam Pata Jora Jora', 'Ankita Das')
    ).toBe(false);
    expect(
      isCleanOriginalAudioMatch('Aam Pata Jora Jora', 'Sagar Ghosh', 'Aam Pata Jora Jora', 'Wow Kidz')
    ).toBe(false);
    expect(
      isCleanOriginalAudioMatch('Housewife', 'Tate McRae', 'Housewife', 'Satbir Aujla')
    ).toBe(false);
    expect(
      isCleanOriginalAudioMatch('Wavy', 'Karan Aujla', 'Wavy', 'Twinbeatz')
    ).toBe(false);
  });

  it('rejects remakes, remixes, covers, and lofi flips when original is requested', () => {
    expect(
      isCleanOriginalAudioMatch('Ashke', 'Karan Aujla', 'Ashke (Remake)', 'Abhijeet Singh', {
        expectedDurationSec: 218,
        candDurationSec: 165,
      })
    ).toBe(false);
    expect(
      checkCleanTrackMatch(
        'Blinding Lights',
        'The Weeknd',
        'The Weeknd - Blinding lights (Lee Wright Remake)',
        'Lee Wright',
        { expectedDurationSec: 200, candDurationSec: 160 }
      )
    ).toBe(-1);
    expect(
      checkCleanTrackMatch(
        'Blinding Lights',
        'The Weeknd',
        'The Weeknd - Blinding lights (Pivalk Remix)',
        'Pivalk',
        { expectedDurationSec: 200, candDurationSec: 93 }
      )
    ).toBe(-1);
    expect(
      checkCleanTrackMatch(
        'Blinding Lights',
        'The Weeknd',
        'The Weeknd - Blinding Lights full',
        'Minh Prime',
        { expectedDurationSec: 200, candDurationSec: 763 }
      )
    ).toBe(-1);
  });

  it('accepts genuine exact artist + title + duration matches', () => {
    expect(
      isCleanOriginalAudioMatch('Blinding Lights', 'The Weeknd', 'Blinding Lights', 'The Weeknd', {
        expectedDurationSec: 200,
        candDurationSec: 202,
      })
    ).toBe(true);
    expect(
      isCleanOriginalAudioMatch('Ashke', 'Karan Aujla, Mxrci', 'Ashke', 'Karan Aujla, MXRCI', {
        expectedDurationSec: 218,
        candDurationSec: 217,
      })
    ).toBe(true);
    expect(
      isCleanOriginalAudioMatch('Wavy', 'Karan Aujla', 'Wavy', 'Karan Aujla, Jay Trak', {
        expectedDurationSec: 161,
        candDurationSec: 161,
      })
    ).toBe(true);
    expect(
      checkCleanTrackMatch('Wavy', 'Karan Aujla', 'Wavy - Karan Aujla', 'Bamb Records', {
        expectedDurationSec: 161,
        candDurationSec: 161,
      })
    ).toBeGreaterThanOrEqual(85);
  });

  it('accepts identical short artist names (Sia, U2, BTS) without substring false positives', () => {
    expect(
      checkCleanTrackMatch('Chandelier', 'Sia', 'Chandelier', 'Sia', {
        expectedDurationSec: 216,
        candDurationSec: 216,
      })
    ).toBeGreaterThanOrEqual(85);
    expect(
      checkCleanTrackMatch('Chandelier', 'Sia', 'Chandelier', 'Asia Pop', {
        expectedDurationSec: 216,
        candDurationSec: 216,
      })
    ).toBe(-1);
    expect(
      checkCleanTrackMatch('With or Without You', 'U2', 'With or Without You', 'U2', {
        expectedDurationSec: 296,
        candDurationSec: 296,
      })
    ).toBeGreaterThanOrEqual(85);
  });

  it('matches live/flip as bounded tokens (no Olivia/Flipp false reject) and keeps labels after pipe', () => {
    expect(
      isCleanOriginalAudioMatch('drivers license', 'Olivia Rodrigo', 'drivers license', 'Olivia Rodrigo', {
        expectedDurationSec: 242,
        candDurationSec: 242,
      })
    ).toBe(true);
    expect(
      isCleanOriginalAudioMatch('Leave Me Alone', 'Flipp Dinero', 'Leave Me Alone', 'Flipp Dinero', {
        expectedDurationSec: 195,
        candDurationSec: 195,
      })
    ).toBe(true);
    expect(
      isCleanOriginalAudioMatch('drivers license', 'Olivia Rodrigo', 'drivers license (Live)', 'Olivia Rodrigo', {
        expectedDurationSec: 242,
        candDurationSec: 242,
      })
    ).toBe(false);
    expect(
      isCleanOriginalAudioMatch('Kesariya', 'Arijit Singh', 'Kesariya (Flip)', 'Arijit Singh', {
        expectedDurationSec: 268,
        candDurationSec: 268,
      })
    ).toBe(false);
    expect(
      isCleanOriginalAudioMatch('Kesariya', 'Arijit Singh', 'Kesariya | Live Performance', 'Arijit Singh', {
        expectedDurationSec: 268,
        candDurationSec: 268,
      })
    ).toBe(false);
    expect(
      checkCleanTrackMatch('Kesariya', 'Arijit Singh', 'Kesariya | Live Performance', 'Arijit Singh', {
        expectedDurationSec: 268,
        candDurationSec: 268,
      })
    ).toBe(-1);
    expect(
      isCleanOriginalAudioMatch('Kesariya | Live Performance', 'Arijit Singh', 'Kesariya', 'Arijit Singh', {
        expectedDurationSec: 268,
        candDurationSec: 268,
      })
    ).toBe(false);
  });
});

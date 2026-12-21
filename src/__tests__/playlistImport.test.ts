import { describe, it, expect } from 'vitest';
import {
  describeImportUrl,
  exportTracksToCsv,
  exportTracksToM3u,
  normalizeMatchConfidence,
  parseCsvTracks,
  parseImportUrl,
  parseM3uTracks,
  parsePlainTrackList,
  parseSpotifyEmbedEntity,
} from '../services/playlistImport';
import { scoreCandidate } from '../services/neocore/trackMatcher';

describe('playlistImport parsers & matcher', () => {
  it('parses Spotify web, locale, embed, URI, and short URLs', () => {
    const web = parseImportUrl(
      'https://open.spotify.com/track/5HpPUcIGwAuUGQzSOkomk9?si=W2tjSMp8RMWLk9X_9keihA&utm_source=whatsapp'
    );
    expect(web).toEqual({
      platform: 'spotify',
      kind: 'track',
      id: '5HpPUcIGwAuUGQzSOkomk9',
      canonicalUrl: 'https://open.spotify.com/track/5HpPUcIGwAuUGQzSOkomk9',
    });

    const intl = parseImportUrl('https://open.spotify.com/intl-en/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc');
    expect(intl?.platform).toBe('spotify');
    expect(intl?.kind).toBe('playlist');
    expect(intl?.id).toBe('37i9dQZF1DXcBWIGoYBM5M');

    const uri = parseImportUrl('spotify:album:4yP0hdKOZPNshxUOjY0cZj');
    expect(uri?.kind).toBe('album');
    expect(uri?.id).toBe('4yP0hdKOZPNshxUOjY0cZj');

    const short = parseImportUrl('https://spotify.link/AbCd1234');
    expect(short?.kind).toBe('shortlink');
    expect(describeImportUrl('https://spotify.link/AbCd1234')).toBe('Spotify Short Link');
  });

  it('parses YouTube Music playlist, YouTube track, and Deezer URLs', () => {
    const ytPl = parseImportUrl('https://music.youtube.com/playlist?list=PL1234567890_abc');
    expect(ytPl?.platform).toBe('youtube');
    expect(ytPl?.kind).toBe('playlist');
    expect(ytPl?.id).toBe('PL1234567890_abc');

    const ytTrk = parseImportUrl('https://youtu.be/fOwz3kDyP6k?si=test');
    expect(ytTrk?.platform).toBe('youtube');
    expect(ytTrk?.kind).toBe('track');
    expect(ytTrk?.id).toBe('fOwz3kDyP6k');

    const dz = parseImportUrl('https://www.deezer.com/en/playlist/908622995');
    expect(dz?.platform).toBe('deezer');
    expect(dz?.kind).toBe('playlist');
    expect(dz?.id).toBe('908622995');
  });

  it('extracts visualIdentity cover art from Spotify single-track embeds', () => {
    const entity = {
      type: 'track',
      name: 'Aam Pata Jora Jora',
      title: 'Aam Pata Jora Jora',
      artists: [{ name: 'Sagar Ghosh' }],
      duration: 168411,
      isExplicit: false,
      visualIdentity: {
        image: [
          { url: 'https://image-cdn-ak.spotifycdn.com/small', maxWidth: 64, maxHeight: 64 },
          { url: 'https://image-cdn-ak.spotifycdn.com/large', maxWidth: 300, maxHeight: 300 },
        ],
      },
      audioPreview: { url: 'https://p.scdn.co/mp3-preview/sample' },
    };

    const parsed = parseSpotifyEmbedEntity(entity, 'https://open.spotify.com/track/5HpPUcIGwAuUGQzSOkomk9');
    expect(parsed?.playlistName).toBe('Aam Pata Jora Jora');
    expect(parsed?.playlistCover).toBe('https://image-cdn-ak.spotifycdn.com/large');
    expect(parsed?.tracks).toHaveLength(1);
    expect(parsed?.tracks[0]?.artist).toBe('Sagar Ghosh');
    expect(parsed?.tracks[0]?.durationSec).toBe(168);
  });

  it('parses CSV (Exportify), M3U, JSON, and plain tracklist formats', () => {
    const csv = `Track Name,Artist Name(s),Album Name,Duration (ms),ISRC\n"Kesariya","Arijit Singh;Pritam","Brahmastra",268000,INS182201441`;
    const fromCsv = parseCsvTracks(csv);
    expect(fromCsv).toHaveLength(1);
    expect(fromCsv[0]).toMatchObject({
      title: 'Kesariya',
      artist: 'Arijit Singh, Pritam',
      album: 'Brahmastra',
      durationSec: 268,
      isrc: 'INS182201441',
    });

    const m3u = `#EXTM3U\n#EXTINF:200,The Weeknd - Blinding Lights\nfile.mp3`;
    expect(parseM3uTracks(m3u)[0]).toMatchObject({
      artist: 'The Weeknd',
      title: 'Blinding Lights',
      durationSec: 200,
    });

    const auto = parsePlainTrackList('1. Wavy - Karan Aujla\n2. Starboy by The Weeknd\nAshke\tKaran Aujla');
    expect(auto).toHaveLength(3);
    expect(auto[0]).toEqual({ title: 'Wavy', artist: 'Karan Aujla' });
    expect(auto[1]).toEqual({ title: 'Starboy', artist: 'The Weeknd' });
    expect(auto[2]).toEqual({ title: 'Ashke', artist: 'Karan Aujla', album: null });
  });

  it('scores Sagar Ghosh Aam Pata Jora Jora above wrong-artist rhymes', () => {
    const good = scoreCandidate(
      {
        title: 'Aam Pata Jora Jora Phonk | আম পাতা জোড়া জোড়া | Sagar Ghosh | New Bengali Phonk Song 2026',
        artist: 'Sagar Ghosh',
        album: 'Single',
        durationSec: 169,
      },
      { title: 'Aam Pata Jora Jora', artist: 'Sagar Ghosh', durationSec: 168 }
    );
    const wrongRhyme = scoreCandidate(
      { title: 'Aam Pata Jora Jora', artist: 'Ankita Das', album: 'Rhymes', durationSec: 82 },
      { title: 'Aam Pata Jora Jora', artist: 'Sagar Ghosh', durationSec: 168 }
    );
    expect(good).not.toBeNull();
    expect(good!).toBeGreaterThanOrEqual(135);
    expect(wrongRhyme).toBeNull();
    expect(normalizeMatchConfidence(good).confidence).toBe('exact');
  });

  it('exports CSV and M3U playlists cleanly', () => {
    const sampleTracks: any[] = [
      { id: 'jio_1', title: 'Kesariya', artists: ['Arijit Singh'], album: 'Brahmastra', duration: 268, source: 'jiosaavn' },
    ];
    expect(exportTracksToCsv(sampleTracks)).toContain('"Kesariya"');
    expect(exportTracksToM3u('Roadtrip', sampleTracks)).toContain('#EXTINF:268,Arijit Singh - Kesariya');
  });
});

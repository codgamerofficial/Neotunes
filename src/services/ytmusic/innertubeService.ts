import { Innertube, YTNodes } from 'youtubei.js';

export type YtmItemKind = 'song' | 'video' | 'album' | 'playlist' | 'artist' | 'unknown';

export interface YtmArtistRef {
  name: string;
  id: string | null;
}

export interface YtmAlbumRef {
  name: string;
  id: string | null;
}

export interface YtmMusicItem {
  kind: YtmItemKind;
  id: string;
  title: string;
  subtitle: string;
  artists: YtmArtistRef[];
  album: YtmAlbumRef | null;
  thumbnail: string | null;
  wide: boolean;
  durationSec: number | null;
  explicit: boolean;
}

export interface YtmShelf {
  title: string;
  strapline: string | null;
  layout: 'tracks' | 'square' | 'video' | 'circle';
  items: YtmMusicItem[];
  seeAll: { browseId: string; params: string | null } | null;
}

export interface YtmTrack {
  videoId: string;
  title: string;
  artists: YtmArtistRef[];
  album: YtmAlbumRef | null;
  durationSec: number | null;
  explicit: boolean;
  thumbnail: string | null;
  index: number | null;
  plays: string | null;
}

export interface YtmCategory {
  title: string;
  color: string;
  browseId: string;
  params: string | null;
}

export interface YtmCategoryGroup {
  title: string;
  categories: YtmCategory[];
}

type AnyNode = { type?: string } & Record<string, any>;

let ytInstancePromise: Promise<Innertube> | null = null;

export async function getInnertube(): Promise<Innertube> {
  if (!ytInstancePromise) {
    ytInstancePromise = Innertube.create({ retrieve_player: false }).catch((err) => {
      ytInstancePromise = null;
      throw err;
    });
  }
  return ytInstancePromise;
}

const textOf = (val: any): string => {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val.text === 'string') return val.text.trim();
  if (Array.isArray(val.runs)) return val.runs.map((r: any) => r?.text || '').join('').trim();
  return '';
};

function largestThumb(thumbs: any): string | null {
  const list = Array.isArray(thumbs) ? thumbs : thumbs?.contents;
  if (!Array.isArray(list) || list.length === 0) return null;
  const sorted = [...list].sort((a, b) => (b?.width || 0) - (a?.width || 0));
  return sorted[0]?.url || null;
}

function isWideThumb(thumbs: any): boolean {
  const list = Array.isArray(thumbs) ? thumbs : thumbs?.contents;
  const first = Array.isArray(list) ? list[0] : null;
  return Boolean(first && first.width && first.height && first.width > first.height * 1.25);
}

function explicitOf(badges: any): boolean {
  if (!Array.isArray(badges)) return false;
  return badges.some(
    (b: any) => /explicit/i.test(b?.label || '') || /EXPLICIT/.test(b?.icon_type || '')
  );
}

function linkOf(endpoint: any): { browseId: string; params: string | null } | null {
  const payload = endpoint?.payload;
  return payload?.browseId ? { browseId: payload.browseId, params: payload.params ?? null } : null;
}

function kindOf(itemType?: string, id?: string): YtmItemKind {
  switch (itemType) {
    case 'song': return 'song';
    case 'video': return 'video';
    case 'album': return 'album';
    case 'playlist': return 'playlist';
    case 'artist':
    case 'library_artist': return 'artist';
  }
  if (id?.startsWith('MPREb_') || id?.startsWith('OLAK5uy_')) return 'album';
  if (id?.startsWith('VL') || id?.startsWith('PL') || id?.startsWith('RDCLAK')) return 'playlist';
  if (id?.startsWith('UC')) return 'artist';
  if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return 'song';
  return 'unknown';
}

function artistsOf(list: any): YtmArtistRef[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a?.name)
    .map((a) => ({ name: String(a.name), id: a.channel_id ?? null }));
}

function parseArtistsFromSubtitle(sub: string): YtmArtistRef[] {
  if (!sub) return [];
  const cleanTokens = sub
    .split('•')
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length > 0 &&
        !/^(song|video|album|ep|single|playlist)$/i.test(s) &&
        !/^\d{1,2}:\d{2}(:\d{2})?$/.test(s) &&
        !/\b(views?|plays?|subscribers?|songs?|tracks?)\b/i.test(s)
    );
  if (cleanTokens.length === 0) return [];
  return cleanTokens[0]!
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map((n) => n.trim())
    .filter((n) => n.length > 0 && n.toLowerCase() !== 'youtube')
    .map((name) => ({ name, id: null }));
}

function mapResponsiveItem(node: AnyNode): YtmMusicItem | null {
  const linked = linkOf(node.endpoint)?.browseId;
  const id = node.id ?? (linked?.startsWith('MPLAUC') ? linked.slice(4) : linked);
  if (!id) return null;
  if (node.item_type === 'non_music_track' || node.item_type === 'podcast' || node.item_type === 'episode') {
    return null;
  }
  const kind = kindOf(node.item_type, id);
  const rawSub = textOf(node.subtitle);
  let artists = artistsOf(node.artists ?? node.authors ?? (node.author ? [node.author] : undefined));
  if (artists.length === 0 && kind !== 'artist' && rawSub) {
    artists = parseArtistsFromSubtitle(rawSub);
  }
  const album: YtmAlbumRef | null = node.album ? { name: node.album.name, id: node.album.id ?? null } : null;
  const title = (kind === 'artist' ? node.name : undefined) ?? node.title ?? node.name ?? '';
  const sub = rawSub || artists.map((a) => a.name).join(', ');

  return {
    kind,
    id: String(id),
    title: String(title || 'Untitled'),
    subtitle: sub,
    artists,
    album,
    thumbnail: largestThumb(node.thumbnail),
    wide: kind === 'video' || isWideThumb(node.thumbnail),
    durationSec: node.duration?.seconds ?? null,
    explicit: explicitOf(node.badges),
  };
}

function mapTwoRowItem(node: AnyNode): YtmMusicItem | null {
  const id = node.id ?? linkOf(node.endpoint)?.browseId ?? node.endpoint?.payload?.videoId;
  if (!id) return null;
  const kind = kindOf(node.item_type, id);
  const artists = artistsOf(node.artists ?? (node.author ? [node.author] : undefined));
  return {
    kind,
    id: String(id),
    title: textOf(node.title) || 'Untitled',
    subtitle: textOf(node.subtitle) || artists.map((a) => a.name).join(', '),
    artists,
    album: null,
    thumbnail: largestThumb(node.thumbnail),
    wide: kind === 'video' || isWideThumb(node.thumbnail),
    durationSec: null,
    explicit: explicitOf(node.badges),
  };
}

function mapItem(node: any): YtmMusicItem | null {
  if (!node || typeof node !== 'object') return null;
  if (node.type === 'MusicResponsiveListItem') return mapResponsiveItem(node);
  if (node.type === 'MusicTwoRowItem') return mapTwoRowItem(node);
  return null;
}

function mapTrack(node: any): YtmTrack | null {
  if (!node || node.type !== 'MusicResponsiveListItem' || !node.id) return null;
  if (node.item_type && node.item_type !== 'song' && node.item_type !== 'video') return null;
  const index = Number.parseInt(textOf(node.index), 10);
  const plays = Array.isArray(node.flex_columns)
    ? node.flex_columns.map((c: any) => textOf(c?.title)).find((t: string) => /\b(plays|views)$/i.test(t))
    : null;
  return {
    videoId: String(node.id),
    title: String(node.title || 'Untitled'),
    artists: artistsOf(node.artists ?? node.authors),
    album: node.album ? { name: node.album.name, id: node.album.id ?? null } : null,
    durationSec: node.duration?.seconds ?? null,
    explicit: explicitOf(node.badges),
    thumbnail: largestThumb(node.thumbnail),
    index: Number.isFinite(index) ? index : null,
    plays: plays || node.views || null,
  };
}

function layoutFor(items: YtmMusicItem[], fromList: boolean): YtmShelf['layout'] {
  if (!items.length) return 'square';
  if (fromList && (items[0]?.kind === 'song' || items[0]?.kind === 'video')) return 'tracks';
  if (items.every((i) => i.kind === 'artist')) return 'circle';
  if (items.filter((i) => i.wide).length > items.length / 2) return 'video';
  return 'square';
}

function mapShelf(node: any): YtmShelf | null {
  if (!node || typeof node !== 'object') return null;
  if (node.type === 'MusicCarouselShelf') {
    const items = (node.contents || []).map(mapItem).filter((x: any): x is YtmMusicItem => Boolean(x));
    if (!items.length) return null;
    const fromList = node.contents?.[0]?.type === 'MusicResponsiveListItem';
    return {
      title: textOf(node.header?.title),
      strapline: textOf(node.header?.strapline) || null,
      layout: layoutFor(items, fromList),
      items,
      seeAll: linkOf(node.header?.more_content?.endpoint),
    };
  }
  if (node.type === 'MusicShelf') {
    const items = (node.contents || []).map(mapItem).filter((x: any): x is YtmMusicItem => Boolean(x));
    if (!items.length) return null;
    return {
      title: textOf(node.title),
      strapline: null,
      layout: layoutFor(items, true),
      items,
      seeAll: linkOf(node.endpoint ?? node.bottom_button?.endpoint),
    };
  }
  return null;
}

function argbToCss(argb: number): string {
  const r = (argb >>> 16) & 0xff;
  const g = (argb >>> 8) & 0xff;
  const b = argb & 0xff;
  return `rgb(${r}, ${g}, ${b})`;
}

export async function fetchYtmHome(): Promise<YtmShelf[]> {
  const yt = await getInnertube();
  const feed = await yt.music.getHomeFeed();
  return (feed.sections || []).map(mapShelf).filter((s): s is YtmShelf => Boolean(s && s.title));
}

export async function fetchYtmExplore(): Promise<YtmShelf[]> {
  const yt = await getInnertube();
  const explore = await yt.music.getExplore();
  return (explore.sections || []).map(mapShelf).filter((s): s is YtmShelf => Boolean(s && s.title));
}

export async function fetchYtmCategories(): Promise<YtmCategoryGroup[]> {
  const yt = await getInnertube();
  const response = await yt.actions.execute('/browse', {
    browseId: 'FEmusic_moods_and_genres',
    client: 'YTMUSIC',
  });
  const groups: YtmCategoryGroup[] = [];
  const walk = (node: any) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const grid = node.gridRenderer;
    if (grid?.items) {
      const categories: YtmCategory[] = [];
      for (const entry of grid.items) {
        const btn = entry?.musicNavigationButtonRenderer;
        const browse = btn?.clickCommand?.browseEndpoint;
        if (!btn || !browse?.browseId) continue;
        categories.push({
          title: (btn.buttonText?.runs || []).map((r: any) => r.text).join('') || 'Genre',
          color: argbToCss(btn.solid?.leftStripeColor ?? 0xfffa586a),
          browseId: browse.browseId,
          params: browse.params ?? null,
        });
      }
      if (categories.length) {
        groups.push({
          title: (grid.header?.gridHeaderRenderer?.title?.runs || []).map((r: any) => r.text).join('') || 'Moods & Genres',
          categories,
        });
      }
      return;
    }
    Object.values(node).forEach(walk);
  };
  walk(response.data);
  return groups;
}

export async function fetchYtmSuggestions(query: string) {
  const yt = await getInnertube();
  const sections = await yt.music.getSearchSuggestions(query);
  const queries: { text: string; typed: string; rest: string }[] = [];
  const items: YtmMusicItem[] = [];

  for (const section of sections as any[]) {
    for (const node of section?.contents || []) {
      if (node?.type === 'SearchSuggestion') {
        const runs = node.suggestion?.runs || [{ text: node.suggestion?.text || '', bold: false }];
        const typed = runs.filter((r: any) => r.bold).map((r: any) => r.text).join('');
        const rest = runs.filter((r: any) => !r.bold).map((r: any) => r.text).join('');
        queries.push({ text: node.suggestion?.text || typed + rest, typed, rest });
      } else {
        const mapped = mapItem(node);
        if (mapped) items.push(mapped);
      }
    }
  }
  return { queries, items };
}

export async function fetchYtmUpNext(videoId: string): Promise<YtmTrack[]> {
  const yt = await getInnertube();
  const upNext = await yt.music.getUpNext(videoId);
  const tracks: YtmTrack[] = [];
  for (const node of (upNext as any)?.contents || []) {
    const vid = node?.video_id || node?.id;
    if (!vid) continue;
    tracks.push({
      videoId: String(vid),
      title: textOf(node.title) || 'Untitled',
      artists: artistsOf(node.artists ?? node.short_byline?.runs?.map((r: any) => ({ name: r.text, channel_id: r.endpoint?.payload?.browseId }))),
      album: null,
      durationSec: node.duration?.seconds ?? null,
      explicit: explicitOf(node.badges),
      thumbnail: largestThumb(node.thumbnail),
      index: null,
      plays: null,
    });
  }
  return tracks;
}

export async function fetchYtmAlbum(id: string) {
  const yt = await getInnertube();
  const album = await yt.music.getAlbum(id);
  const header = album.header as any;
  const strapline = header?.strapline_text_one;
  const artists: YtmArtistRef[] = (strapline?.runs || [])
    .filter((r: any) => r?.text?.trim() && !/^[•,&]$/.test(r.text.trim()))
    .map((r: any) => ({ name: r.text.trim(), id: linkOf(r.endpoint)?.browseId ?? null }));

  return {
    id,
    title: textOf(header?.title) || 'Album',
    subtitle: textOf(header?.subtitle),
    meta: textOf(header?.second_subtitle),
    description: textOf(header?.description?.description) || null,
    thumbnail: largestThumb(header?.thumbnail),
    artists,
    explicit: explicitOf(header?.subtitle_badge),
    tracks: (album.contents || []).map(mapTrack).filter((t): t is YtmTrack => Boolean(t)),
    more: (album.sections || []).map(mapShelf).filter((s): s is YtmShelf => Boolean(s && s.title)),
  };
}

export async function fetchYtmArtist(id: string) {
  const yt = await getInnertube();
  const artist = await yt.music.getArtist(id);
  const header = artist.header as any;
  const sections = (artist.sections || []) as AnyNode[];
  const topShelf = sections.find((s) => s.type === 'MusicShelf');
  return {
    id,
    name: textOf(header?.title) || 'Artist',
    description: header?.description ? textOf(header.description) || null : null,
    heroImage: largestThumb(header?.thumbnail),
    audience: textOf(header?.subscription_button?.subscriber_count) || null,
    topSongs: (topShelf?.contents || []).map(mapTrack).filter((t: YtmTrack | null): t is YtmTrack => Boolean(t)),
    shelves: sections
      .filter((s) => s.type !== 'MusicShelf')
      .map(mapShelf)
      .filter((s): s is YtmShelf => Boolean(s && s.title)),
  };
}

export async function fetchYtmPlaylist(id: string) {
  const yt = await getInnertube();
  const playlist = await yt.music.getPlaylist(id);
  const header = playlist.header as any;
  return {
    id,
    title: textOf(header?.title) || 'Playlist',
    subtitle: textOf(header?.subtitle),
    meta: textOf(header?.second_subtitle),
    description: textOf(header?.description?.description) || null,
    thumbnail: largestThumb(header?.thumbnail),
    tracks: (playlist.items || []).map(mapTrack).filter((t): t is YtmTrack => Boolean(t)),
  };
}

export async function fetchYtmBrowse(browseId: string, params?: string | null) {
  const yt = await getInnertube();
  const response = await yt.actions.execute('/browse', {
    browseId,
    ...(params ? { params } : {}),
    client: 'YTMUSIC',
    parse: true,
  });
  const memo = (response as any).contents_memo;
  const sections = [
    ...(memo?.getType(YTNodes.Grid) ?? []),
    ...(memo?.getType(YTNodes.MusicCarouselShelf) ?? []),
    ...(memo?.getType(YTNodes.MusicShelf) ?? []),
    ...(memo?.getType(YTNodes.MusicPlaylistShelf) ?? []),
  ];
  const header = memo?.getType(YTNodes.MusicHeader)?.[0] ?? (response as any).header;
  const grid: YtmMusicItem[] = [];
  const tracks: YtmTrack[] = [];

  for (const sec of sections as AnyNode[]) {
    if (sec.type === 'Grid' || sec.type === 'GridRenderer') {
      for (const item of sec.items || sec.contents || []) {
        const mapped = mapItem(item);
        if (mapped) grid.push(mapped);
      }
    } else if (sec.type === 'MusicPlaylistShelf' || sec.type === 'MusicShelf') {
      for (const item of sec.contents || []) {
        const t = mapTrack(item);
        if (t) tracks.push(t);
        else {
          const mapped = mapItem(item);
          if (mapped && mapped.kind !== 'song' && mapped.kind !== 'video') grid.push(mapped);
        }
      }
    }
  }

  return {
    title: textOf(header?.title) || 'Browse',
    shelves: sections.map(mapShelf).filter((s): s is YtmShelf => Boolean(s && s.title)),
    grid,
    tracks,
  };
}

export interface YtmSearchResult {
  songs: YtmMusicItem[];
  videos: YtmMusicItem[];
  artists: YtmMusicItem[];
  albums: YtmMusicItem[];
  playlists: YtmMusicItem[];
}

function collectSearchItems(res: any): YtmMusicItem[] {
  const out: YtmMusicItem[] = [];
  if (Array.isArray(res?.results)) {
    for (const r of res.results) {
      const m = mapItem(r);
      if (m) out.push(m);
    }
  }
  if (Array.isArray(res?.contents)) {
    for (const sec of res.contents) {
      for (const c of sec?.contents || []) {
        const m = mapItem(c);
        if (m) out.push(m);
      }
    }
  }
  return out;
}

export async function fetchYtmSearch(query: string): Promise<YtmSearchResult> {
  const q = query.trim();
  if (!q) return { songs: [], videos: [], artists: [], albums: [], playlists: [] };

  const yt = await getInnertube();
  const withTimeout = <T>(p: Promise<T>, ms = 2400): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, rej) => setTimeout(() => rej(new Error('YTM search timeout')), ms)),
    ]);

  const [songRes, videoRes, artistRes, albumRes, playlistRes] = await Promise.allSettled([
    withTimeout(yt.music.search(q, { type: 'song' })),
    withTimeout(yt.music.search(q, { type: 'video' })),
    withTimeout(yt.music.search(q, { type: 'artist' })),
    withTimeout(yt.music.search(q, { type: 'album' })),
    withTimeout(yt.music.search(q, { type: 'playlist' })),
  ]);

  const songs =
    songRes.status === 'fulfilled'
      ? collectSearchItems(songRes.value).filter((i) => i.kind === 'song')
      : [];
  const videos =
    videoRes.status === 'fulfilled'
      ? collectSearchItems(videoRes.value).filter((i) => i.kind === 'video')
      : [];
  const artists =
    artistRes.status === 'fulfilled'
      ? collectSearchItems(artistRes.value).filter((i) => i.kind === 'artist')
      : [];
  const albums =
    albumRes.status === 'fulfilled'
      ? collectSearchItems(albumRes.value).filter((i) => i.kind === 'album')
      : [];
  const playlists =
    playlistRes.status === 'fulfilled'
      ? collectSearchItems(playlistRes.value).filter((i) => i.kind === 'playlist')
      : [];

  return {
    songs: songs.slice(0, 20),
    videos: videos.slice(0, 8),
    artists: artists.slice(0, 6),
    albums: albums.slice(0, 8),
    playlists: playlists.slice(0, 8),
  };
}

import type { Href, useRouter } from 'expo-router';

type AppRouter = ReturnType<typeof useRouter>;
type PushTarget = Parameters<AppRouter['push']>[0];

export function pushArtistScreen(router: AppRouter, id: string, name?: string) {
  const target = {
    pathname: '/artist/[id]',
    params: { id, ...(name ? { name } : {}) },
  } as unknown as Href;
  router.push(target as PushTarget);
}

export function pushAlbumScreen(router: AppRouter, id: string, title?: string, artist?: string) {
  const target = {
    pathname: '/album/[id]',
    params: { id, ...(title ? { title } : {}), ...(artist ? { artist } : {}) },
  } as unknown as Href;
  router.push(target as PushTarget);
}

export function pushPlaylistScreen(router: AppRouter, id: string, title?: string) {
  const target = {
    pathname: '/playlist/[id]',
    params: { id, ...(title ? { title } : {}) },
  } as unknown as Href;
  router.push(target as PushTarget);
}

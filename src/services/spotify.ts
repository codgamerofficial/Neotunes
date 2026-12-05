import { Redis } from '@upstash/redis';

const redis = (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    })
  : null;

export function validateSpotifyCredentials(clientId: string | undefined, clientSecret: string | undefined): boolean {
  if (!clientId || !clientSecret) return false;
  const id = clientId.trim();
  const secret = clientSecret.trim();
  if (id === '' || secret === '') return false;
  if (id.startsWith('your_') || secret.startsWith('your_')) return false;
  if (id.length < 10 || secret.length < 10) return false;
  return true;
}

const gSpotify = globalThis as unknown as {
  __neoSpotifyBlockedUntil?: number;
  __neoSpotifyTokenPromise?: Promise<string> | null;
};

export function isSpotifyApiAvailable(): boolean {
  return Date.now() >= (gSpotify.__neoSpotifyBlockedUntil || 0);
}

export function markSpotifyApiBlocked(minutes = 15): void {
  gSpotify.__neoSpotifyBlockedUntil = Date.now() + minutes * 60_000;
}

async function fetchSpotifyTokenInternal(): Promise<string> {
  if (!isSpotifyApiAvailable()) {
    throw new Error('Spotify API temporarily unavailable (circuit open).');
  }
  const cacheKey = 'spotify_access_token';
  
  if (redis) {
    try {
      const cachedToken = await redis.get<string>(cacheKey);
      if (cachedToken) {
        return cachedToken;
      }
    } catch (err) {
      console.warn('Redis read error for Spotify token:', err);
    }
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!validateSpotifyCredentials(clientId, clientSecret)) {
    throw new Error('Spotify credentials are not configured or invalid in environment variables.');
  }

  let response: Response | null = null;
  let attempt = 0;
  const maxAttempts = 2;
  let backoffDelay = 400;

  while (attempt < maxAttempts) {
    try {
      response = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        },
        body: 'grant_type=client_credentials',
        cache: 'no-store',
        signal: AbortSignal.timeout(3500),
      });

      if (response.ok) {
        break;
      }

      if (response.status === 401 || response.status === 403) {
        markSpotifyApiBlocked(15);
        break;
      }
      
      const errText = await response.clone().text();
      console.warn(`Spotify token attempt ${attempt + 1} returned status ${response.status}: ${errText}`);
    } catch (err: any) {
      console.warn(`Spotify token attempt ${attempt + 1} threw error: ${err.message}`);
      markSpotifyApiBlocked(3);
      break;
    }

    attempt++;
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, backoffDelay));
      backoffDelay *= 2;
    }
  }

  if (!response || !response.ok) {
    if (!response) markSpotifyApiBlocked(3);
    const errText = response ? await response.text() : 'Connection timeout or network failure';
    const status = response ? response.status : 500;
    throw new Error(`Failed to fetch Spotify token: ${status} - ${errText}`);
  }

  const data = await response.json();
  const token = data.access_token;
  const expiresIn = data.expires_in || 3600;

  if (redis) {
    try {
      // Cache token in Redis, expiring 5 minutes before Spotify's actual expiration
      await redis.set(cacheKey, token, { ex: expiresIn - 300 });
    } catch (err) {
      console.warn('Redis write error for Spotify token:', err);
    }
  }

  return token;
}

export async function getSpotifyAccessToken(): Promise<string> {
  if (!isSpotifyApiAvailable()) {
    throw new Error('Spotify API temporarily unavailable (circuit open).');
  }
  if (!gSpotify.__neoSpotifyTokenPromise) {
    gSpotify.__neoSpotifyTokenPromise = fetchSpotifyTokenInternal().finally(() => {
      gSpotify.__neoSpotifyTokenPromise = null;
    });
  }
  return gSpotify.__neoSpotifyTokenPromise;
}

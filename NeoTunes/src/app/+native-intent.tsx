function isOAuthCallbackPath(rawPath: string): boolean {
  const lower = rawPath.toLowerCase();
  return (
    lower.includes('auth/callback') ||
    lower.includes('auth-callback') ||
    lower.includes('access_token=') ||
    lower.includes('refresh_token=') ||
    lower.includes('error_description=')
  );
}

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (!path) return '/';

  const trimmed = path.trim();
  const lower = trimmed.toLowerCase();

  // Bare scheme launches (e.g. `neotunes:` or `neotunes://`) should open Welcome/Home.
  if (lower === 'neotunes:' || lower === 'neotunes://' || lower === 'neotunes:///') {
    return '/';
  }

  // Warm OAuth return is handled directly inside WebBrowser / Linking in auth.ts.
  // Returning null prevents Expo Router from navigating to /auth/callback (+not-found).
  if (isOAuthCallbackPath(trimmed)) {
    if (!initial) {
      return null;
    }
    return `/auth?oauthCallback=${encodeURIComponent(trimmed)}`;
  }

  return trimmed;
}

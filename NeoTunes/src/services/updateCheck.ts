import Constants from 'expo-constants';

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  apkUrl: string;
}

const REPO = 'codgamerofficial/Neotunes';
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const DEFAULT_RELEASE_PAGE = `https://neotunes.vercel.app/get`;
const DEFAULT_APK_URL = `https://github.com/${REPO}/releases/latest/download/app-release.apk`;

function normalizeVersion(raw: string): number[] {
  return raw
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]!
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export async function checkForNeoTunesUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = Constants.expoConfig?.version || '1.1.1';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const latestTag = String(data.tag_name || `v${currentVersion}`).replace(/^v/i, '');
    const apkAsset = data.assets?.find(
      (asset) => asset.name === 'app-release.apk' || String(asset.name || '').endsWith('.apk')
    );

    return {
      currentVersion,
      latestVersion: latestTag,
      hasUpdate: isNewerVersion(latestTag, currentVersion),
      releaseUrl: data.html_url || DEFAULT_RELEASE_PAGE,
      apkUrl: apkAsset?.browser_download_url || DEFAULT_APK_URL,
    };
  } finally {
    clearTimeout(timeout);
  }
}

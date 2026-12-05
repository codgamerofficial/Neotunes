import { NextResponse } from 'next/server';

const BLOCKED_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  '0.0.0.0',
  'localhost',
  '127.0.0.1',
  '::1',
]);

function isPrivateIpv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function validateTargetUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host) || isPrivateIpv4(host) || host.endsWith('.local')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get('target');
  if (!target) {
    return NextResponse.json({ error: 'Missing target URL' }, { status: 400 });
  }

  const parsed = validateTargetUrl(target);
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid or blocked target URL' }, { status: 400 });
  }

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'NeoTunes-OpenAddon-Bridge/2.0',
      },
      signal: AbortSignal.timeout(10_000),
    });

    const contentType = res.headers.get('content-type') || 'application/json';
    const text = await res.text();

    return new NextResponse(text, {
      status: res.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Addon upstream request failed' },
      { status: 502 }
    );
  }
}

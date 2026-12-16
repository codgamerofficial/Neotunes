import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase-server';

function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext) return '/';
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/';
  }
  return trimmed;
}

function sanitizeMobileRedirect(rawRedirect: string | null): string {
  const fallback = 'neotunes://auth/callback';
  if (!rawRedirect) return fallback;
  const trimmed = rawRedirect.trim();
  if (/^(neotunes|exp):\/\/[A-Za-z0-9._~:/?#@!$&'()*+,;=-]+$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function buildMobileBridgeHtml(appRedirectBase: string): string {
  const escapedBase = JSON.stringify(appRedirectBase);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>NeoTunes — Returning to App</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #05070B;
      color: #F7F8FA;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px;
      text-align: center;
    }
    .card {
      max-width: 360px;
      width: 100%;
      padding: 28px 24px;
      border-radius: 24px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    h1 { font-size: 18px; margin: 0 0 8px; font-weight: 800; }
    p { font-size: 13px; color: rgba(247,248,250,0.68); margin: 0 0 20px; line-height: 1.5; }
    a {
      display: inline-block;
      padding: 12px 22px;
      border-radius: 999px;
      background: #FA586A;
      color: #fff;
      font-weight: 800;
      font-size: 13px;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Signed in to NeoTunes</h1>
    <p>Redirecting you back to the NeoTunes app automatically…</p>
    <a id="deepLink" href="neotunes://auth/callback">Open NeoTunes App</a>
  </div>
  <script>
    (function () {
      var target = ${escapedBase} + window.location.search + window.location.hash;
      var btn = document.getElementById("deepLink");
      if (btn) btn.setAttribute("href", target);
      window.location.replace(target);
    })();
  </script>
</body>
</html>`;
}

function buildWebHashFallbackHtml(safeNext: string): string {
  const escapedNext = JSON.stringify(safeNext);
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Signing in to NeoTunes…</title></head>
<body style="background:#05070B;color:#F7F8FA;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div>Completing sign-in…</div>
  <script>
    (function () {
      var hash = window.location.hash || "";
      if (hash.indexOf("access_token=") !== -1 || hash.indexOf("type=recovery") !== -1) {
        window.location.replace("/auth" + hash);
      } else {
        window.location.replace("/auth?error=auth_callback_failed" + hash);
      }
    })();
  </script>
</body>
</html>`;
}

export async function handleAuthCallback(request: Request): Promise<Response> {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = sanitizeNextPath(searchParams.get('next'));
  const isMobile = searchParams.get('mobile') === '1';
  const oauthError = searchParams.get('error_description') || searchParams.get('error');

  if (isMobile) {
    const appRedirectBase = sanitizeMobileRedirect(searchParams.get('app_redirect'));
    return new NextResponse(buildMobileBridgeHtml(appRedirectBase), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (oauthError) {
    return NextResponse.redirect(`${origin}/auth?error=${encodeURIComponent(oauthError)}`);
  }

  if (code) {
    const supabase = await createClientServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    return NextResponse.redirect(`${origin}/auth?error=${encodeURIComponent(error.message)}`);
  }

  return new NextResponse(buildWebHashFallbackHtml(next), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

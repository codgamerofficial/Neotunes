import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Returns public Supabase client configuration so native/desktop builds can
 * authenticate against the same Supabase project without duplicating keys.
 */
export async function GET() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  const configured =
    Boolean(supabaseUrl && supabaseAnonKey) &&
    !supabaseUrl.includes('placeholder') &&
    !supabaseAnonKey.includes('placeholder');

  if (!configured) {
    return NextResponse.json(
      { configured: false, supabaseUrl: null, supabaseAnonKey: null },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { configured: true, supabaseUrl, supabaseAnonKey },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
      },
    }
  );
}

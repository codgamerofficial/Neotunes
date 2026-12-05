import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase-server';
import { sql, ensureDbUser, isDbAvailable, markDbUnavailable } from '@/lib/db';

export async function GET() {
  if (!isDbAvailable()) {
    return NextResponse.json({ playlists: [], offline: true });
  }

  const supabase = await createClientServer();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ playlists: [], guest: true });
  }

  await ensureDbUser(user);

  try {
    const playlists = await sql`
      SELECT 
        p.*, 
        COUNT(pt.track_id)::integer as "trackCount"
      FROM public.playlists p
      LEFT JOIN public.playlist_tracks pt ON p.id = pt.playlist_id
      WHERE p.user_id = ${user.id} OR p.is_public = true
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `;
    return NextResponse.json({ playlists });
  } catch (error: any) {
    if (markDbUnavailable(error)) {
      return NextResponse.json({ playlists: [], offline: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isDbAvailable()) {
    return NextResponse.json({ error: 'Database unavailable', fallback: 'local' }, { status: 503 });
  }

  const supabase = await createClientServer();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await ensureDbUser(user);

  try {
    const { name, description, isPublic, isCollaborative } = await request.json();

    if (!name) {
      return NextResponse.json({ error: 'Playlist name is required' }, { status: 400 });
    }

    const result = await sql`
      INSERT INTO public.playlists (name, description, is_public, is_collaborative, user_id)
      VALUES (${name}, ${description || ''}, ${isPublic ?? true}, ${isCollaborative ?? false}, ${user.id})
      RETURNING *
    `;

    if (!result || !result[0]) {
      return NextResponse.json({ error: 'Database unavailable', fallback: 'local' }, { status: 503 });
    }

    return NextResponse.json({ playlist: result[0] });
  } catch (error: any) {
    if (markDbUnavailable(error)) {
      return NextResponse.json({ error: 'Database unavailable', fallback: 'local' }, { status: 503 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

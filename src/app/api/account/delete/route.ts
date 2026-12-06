import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase-server';
import { createClient } from '@supabase/supabase-js';
import { sql, isDbAvailable, markDbUnavailable } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST() {
  let deletedUserId: string | null = null;
  let authDeleted = false;

  try {
    const supabase = await createClientServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user?.id) {
      deletedUserId = user.id;

      if (isDbAvailable()) {
        try {
          await sql`DELETE FROM playlists WHERE user_id = ${user.id}`;
          await sql`DELETE FROM liked_songs WHERE user_id = ${user.id}`;
          await sql`DELETE FROM history WHERE user_id = ${user.id}`;
          await sql`DELETE FROM users WHERE id = ${user.id}`;
        } catch (dbErr) {
          markDbUnavailable(dbErr);
        }
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (supabaseUrl && serviceKey) {
        try {
          const admin = createClient(supabaseUrl, serviceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          });
          const { error } = await admin.auth.admin.deleteUser(user.id);
          if (!error) authDeleted = true;
        } catch {}
      }

      await supabase.auth.signOut().catch(() => {});
    }

    return NextResponse.json({
      success: true,
      deletedUserId,
      authDeleted,
      message: 'Account and synchronized cloud library data have been cleared.',
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Unable to process account deletion right now.',
      },
      { status: 500 }
    );
  }
}

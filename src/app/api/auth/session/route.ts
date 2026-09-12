import { NextResponse } from "next/server";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createSupabaseCookieClient();
    const { data } = await supabase.auth.getUser();
    return NextResponse.json({
      authenticated: Boolean(data.user),
      email: data.user?.email ?? null,
    });
  } catch {
    return NextResponse.json({ authenticated: false, email: null });
  }
}

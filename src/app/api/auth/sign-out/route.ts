import { NextResponse } from "next/server";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const supabase = await createSupabaseCookieClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return NextResponse.json(
        { error: { message: "退出登录失败，请稍后重试" } },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: { message: "退出登录失败，请稍后重试" } },
      { status: 500 },
    );
  }
}

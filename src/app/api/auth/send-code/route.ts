import { NextResponse } from "next/server";
import {
  normalizeEmail,
  getAuthErrorMessage,
} from "../../../../lib/auth/validation";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body?.email);
    if (!email) {
      return NextResponse.json(
        { error: { message: "请输入有效的邮箱地址" } },
        { status: 400 },
      );
    }

    const supabase = await createSupabaseCookieClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });

    if (error) {
      return NextResponse.json(
        { error: { message: getAuthErrorMessage(error) } },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: { message: getAuthErrorMessage(error) } },
      { status: 500 },
    );
  }
}

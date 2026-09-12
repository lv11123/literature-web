import { NextResponse } from "next/server";
import {
  normalizeEmail,
  normalizeOtp,
  getAuthErrorMessage,
} from "../../../../lib/auth/validation";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body?.email);
    const token = normalizeOtp(body?.token);
    if (!email || !token) {
      return NextResponse.json(
        { error: { message: "请输入邮箱收到的 6 位验证码" } },
        { status: 400 },
      );
    }

    const supabase = await createSupabaseCookieClient();
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });

    if (error) {
      return NextResponse.json(
        { error: { message: "验证码无效或已过期，请重新获取" } },
        { status: 401 },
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

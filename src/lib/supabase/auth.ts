import { createSupabaseCookieClient } from "./server";

export async function getAuthenticatedUser() {
  try {
    const supabase = await createSupabaseCookieClient();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

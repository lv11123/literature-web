import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createSupabaseCookieClient() {
  const cookieStore = await cookies();
  const url = requireEnvironmentVariable("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = requireEnvironmentVariable("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server components can read cookies but cannot always write them.
        }
      },
    },
  });
}

function requireEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

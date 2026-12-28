import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getServerEnv } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/http";

/**
 * Cliente Supabase user-scoped para Server Components, Server Actions e
 * Route Handlers. Lê/escreve cookies via `next/headers` e respeita a RLS
 * com o JWT do usuário autenticado.
 */
export async function createSupabaseServerClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = getServerEnv();
  const cookieStore = await cookies();

  return createServerClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components não podem escrever cookies; o proxy renova a sessão.
        }
      },
    },
    global: {
      fetch: fetchWithTimeout,
    },
  });
}

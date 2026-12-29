import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/http";

/**
 * Cliente Supabase user-scoped com JWT capturado no momento da Server Action,
 * destinado a trabalho em background (`after()`), quando cookies não estão
 * mais disponíveis. Nunca logar/persistir o token.
 */
export function createSupabaseBearerClient(accessToken: string) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = getServerEnv();

  return createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
      fetch: fetchWithTimeout,
    },
  });
}

export type SupabaseBearerClient = ReturnType<typeof createSupabaseBearerClient>;

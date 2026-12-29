import { createBrowserClient } from "@supabase/ssr";

import { getClientEnv } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/http";

/**
 * Cliente Supabase para Client Components (chave anônima).
 * Usar somente quando estritamente necessário; operações de negócio ocorrem
 * no servidor (cliente user-scoped).
 */
export function createSupabaseBrowserClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = getClientEnv();

  return createBrowserClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: {
      fetch: fetchWithTimeout,
    },
  });
}

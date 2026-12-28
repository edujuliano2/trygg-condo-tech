import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { getServerEnv } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/http";

/**
 * Atualiza a sessão do Supabase (refresh de cookies) e retorna o usuário
 * validado via `auth.getUser()`.
 *
 * Usado apenas pelo proxy (`src/proxy.ts`) como otimização de UX; a
 * autorização é sempre revalidada em layouts, páginas, Server Actions e RLS.
 */
export async function updateSession(request: NextRequest): Promise<{
  response: NextResponse;
  user: User | null;
}> {
  let response = NextResponse.next({ request });

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = getServerEnv();

  const supabase = createServerClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
    global: {
      fetch: fetchWithTimeout,
    },
  });

  let user: User | null = null;

  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error) {
      user = data.user;
    }
  } catch {
    // Falha de rede/timeout ao validar sessão: tratar como não autenticado.
    user = null;
  }

  return { response, user };
}

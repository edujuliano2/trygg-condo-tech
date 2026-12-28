import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { updateSession } from "@/lib/supabase/session";
import { safeRedirectPath } from "@/lib/utils";

const PROTECTED_PREFIXES = ["/painel", "/perfil", "/condominios"];
const AUTH_ENTRY_PATHS = ["/login", "/cadastro"];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

function isAuthEntryPath(pathname: string): boolean {
  return AUTH_ENTRY_PATHS.includes(pathname);
}

function copyResponseCookies(source: NextResponse, target: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  return target;
}

/**
 * Proxy (Next.js 16 — substituto de middleware.ts, V-12).
 *
 * Responsabilidades (UX apenas; autorização é revalidada no layout, páginas,
 * Server Actions e RLS):
 * 1. atualizar cookies da sessão Supabase;
 * 2. redirecionar requisições não autenticadas em rotas protegidas para
 *    `/login?next=<caminho-relativo>`;
 * 3. redirecionar usuários autenticados em `/login` e `/cadastro` para `/painel`.
 */
export default async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!user && isProtectedPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", safeRedirectPath(`${pathname}${search}`, "/painel"));

    const redirectResponse = NextResponse.redirect(url);
    return copyResponseCookies(response, redirectResponse);
  }

  if (user && isAuthEntryPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/painel";
    url.search = "";

    const redirectResponse = NextResponse.redirect(url);
    return copyResponseCookies(response, redirectResponse);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

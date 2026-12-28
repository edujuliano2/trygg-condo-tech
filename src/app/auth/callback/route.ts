import { NextResponse, type NextRequest } from "next/server";

import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/utils";

function buildRedirect(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.nextUrl.origin));
}

/**
 * Troca o código PKCE por sessão (confirmação de cadastro, recuperação de
 * senha e alteração de e-mail). Em falha, redireciona para login ou para
 * `/redefinir-senha?status=token_invalido` (ER-06).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next");
  const safeNext = safeRedirectPath(rawNext, "/painel");
  const isRecoveryFlow = typeof rawNext === "string" && rawNext.startsWith("/redefinir-senha");
  const failurePath = isRecoveryFlow ? "/redefinir-senha?status=token_invalido" : "/login";

  if (!code) {
    logger.warn("auth.callback_missing_code", {});
    return buildRedirect(request, failurePath);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      logger.warn("auth.callback_exchange_failed", {
        errorCode: error.code ?? "exchange_code_failed",
        ...describeError(error),
      });
      return buildRedirect(request, failurePath);
    }
  } catch (error) {
    logger.error("auth.callback_error", describeError(error));
    return buildRedirect(request, failurePath);
  }

  return buildRedirect(request, safeNext);
}

"use server";

import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import {
  AppError,
  ERROR_MESSAGES,
  mapAuthError,
  toActionState,
  type ActionState,
} from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { getServerEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { signUpSchema } from "@/lib/validation/auth";

function captureAuthException(error: unknown, errorCode: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "auth", errorCode },
    });
  } catch {
    // Sentry indisponível não altera o fluxo de resposta.
  }
}

export async function signUpAction(formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({
    full_name: getFormString(formData, "full_name"),
    email: getFormString(formData, "email"),
    password: getFormString(formData, "password"),
    confirmPassword: getFormString(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  let appUrl: string;

  try {
    const env = getServerEnv();
    appUrl = env.APP_URL;
    supabase = await createSupabaseServerClient();
  } catch (error) {
    logger.error("auth.signup_config_error", describeError(error));
    captureAuthException(error, "SERVICE_UNAVAILABLE");
    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: error }));
  }

  const { full_name, email, password } = parsed.data;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name },
      emailRedirectTo: `${appUrl}/auth/callback?next=/painel`,
    },
  });

  if (error) {
    const appError = mapAuthError(error, "signup");

    if (appError.code === "SIGNUP_FAILED" || appError.code === "SERVICE_UNAVAILABLE") {
      logger.error("auth.signup_failed", {
        errorCode: appError.code,
        ...describeError(error),
      });
      captureAuthException(error, appError.code);
    } else {
      logger.warn("auth.signup_failed", {
        errorCode: appError.code,
        ...describeError(error),
      });
    }

    return toActionState(appError);
  }

  // Com confirmação de e-mail habilitada, o Supabase ofusca e-mail existente
  // retornando um usuário com identities vazio (ER-01 — sem enumeração).
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    logger.warn("auth.signup_existing_email_obfuscated", {});
    return { ok: false, formError: ERROR_MESSAGES.SIGNUP_EMAIL_EXISTS };
  }

  // Confirmação habilitada (V-01): sem sessão => tela de verificação de e-mail.
  if (data.session) {
    redirect("/painel");
  }

  redirect("/cadastro/verifique-email");
}

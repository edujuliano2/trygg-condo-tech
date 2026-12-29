"use server";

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
import { requestPasswordResetSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";

function captureRecoveryError(error: unknown, errorCode: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "auth", errorCode },
    });
  } catch {
    // Sentry indisponível não altera o fluxo de resposta.
  }
}

export async function requestPasswordResetAction(formData: FormData): Promise<ActionState> {
  const parsed = requestPasswordResetSchema.safeParse({
    email: getFormString(formData, "email"),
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
    logger.error("auth.password_recovery_config_error", describeError(error));
    captureRecoveryError(error, "SERVICE_UNAVAILABLE");
    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: error }));
  }

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl}/auth/callback?next=/redefinir-senha`,
  });

  if (error) {
    const appError = mapAuthError(error, "password_recovery");
    logger.error("auth.password_recovery_request_failed", {
      errorCode: appError.code,
      ...describeError(error),
    });
    captureRecoveryError(error, appError.code);
    return toActionState(appError);
  }

  // Evento não vinculado à conta (sem ator/organização; sem e-mail em metadata).
  await writeAuditLog({
    actorUserId: null,
    organizationId: null,
    action: AUDIT_ACTIONS.AUTH_PASSWORD_RECOVERY_REQUESTED,
    resourceType: "user",
    resourceId: null,
    metadata: {},
  });

  return {
    ok: true,
    message: ERROR_MESSAGES.PASSWORD_RECOVERY_GENERIC,
  };
}

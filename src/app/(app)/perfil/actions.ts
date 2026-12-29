"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { getServerEnv } from "@/lib/env";
import { AppError, mapAuthError, toActionState, toAppError, type ActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import {
  changeEmailSchema,
  changePasswordSchema,
  updateNameSchema,
} from "@/lib/validation/profile";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import { updateProfileName } from "@/server/profile/service";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function captureProfileException(error: unknown, errorCode: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "profile", errorCode },
    });
  } catch {
    // Sentry indisponível não altera o fluxo de resposta.
  }
}

async function reauthenticate(
  supabase: ServerSupabaseClient,
  email: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: AppError; invalidPassword: boolean }> {
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (!error) {
      return { ok: true };
    }

    const mapped = mapAuthError(error, "login");
    return {
      ok: false,
      error: mapped,
      invalidPassword: mapped.code === "INVALID_CREDENTIALS",
    };
  } catch (error) {
    return {
      ok: false,
      error: new AppError("SERVICE_UNAVAILABLE", { cause: error }),
      invalidPassword: false,
    };
  }
}

export async function updateNameAction(formData: FormData): Promise<ActionState> {
  const parsed = updateNameSchema.safeParse({
    full_name: getFormString(formData, "full_name"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionState(auth.error);
  }

  const { user, organization } = auth.context;

  try {
    const updated = await updateProfileName(auth.supabase, user.id, parsed.data.full_name);

    if (!updated) {
      const appError = new AppError("SERVICE_UNAVAILABLE", {
        internalMessage: "profile.update_name_not_persisted",
      });
      logger.error("profile.update_name_not_persisted", { userId: user.id });
      captureProfileException(appError, appError.code);
      return toActionState(appError);
    }
  } catch (error) {
    const appError = toAppError(error);
    logger.error("profile.update_name_failed", {
      userId: user.id,
      errorCode: appError.code,
      ...describeError(error),
    });
    captureProfileException(error, appError.code);
    return toActionState(appError);
  }

  await writeAuditLog({
    actorUserId: user.id,
    organizationId: organization.id,
    action: AUDIT_ACTIONS.PROFILE_NAME_UPDATED,
    resourceType: "user",
    resourceId: user.id,
    metadata: {},
  });

  revalidatePath("/perfil");

  return { ok: true, message: "Nome atualizado com sucesso." };
}

export async function changePasswordAction(formData: FormData): Promise<ActionState> {
  const parsed = changePasswordSchema.safeParse({
    currentPassword: getFormString(formData, "currentPassword"),
    newPassword: getFormString(formData, "newPassword"),
    confirmPassword: getFormString(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionState(auth.error);
  }

  const { user, organization } = auth.context;
  const userEmail = user.email;

  if (!userEmail) {
    logger.error("profile.change_password_missing_email", { userId: user.id });
    return toActionState(new AppError("UNAUTHENTICATED"));
  }

  const reauth = await reauthenticate(auth.supabase, userEmail, parsed.data.currentPassword);

  if (!reauth.ok) {
    if (reauth.invalidPassword) {
      logger.warn("profile.password_reauth_failed", {
        userId: user.id,
        errorCode: "INVALID_CREDENTIALS",
      });
      return {
        ok: false,
        fieldErrors: { currentPassword: ["Senha atual incorreta."] },
      };
    }

    logger.error("profile.password_reauth_failed", {
      userId: user.id,
      errorCode: reauth.error.code,
    });
    captureProfileException(reauth.error, reauth.error.code);
    return toActionState(reauth.error);
  }

  const { error: updateError } = await auth.supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateError) {
    const appError = mapAuthError(updateError, "password_change");

    if (appError.code === "WEAK_PASSWORD" || appError.code === "VALIDATION_ERROR") {
      logger.warn("profile.password_change_failed", {
        userId: user.id,
        errorCode: appError.code,
      });
    } else {
      logger.error("profile.password_change_failed", {
        userId: user.id,
        errorCode: appError.code,
        ...describeError(updateError),
      });
      captureProfileException(updateError, appError.code);
    }

    return toActionState(appError);
  }

  await writeAuditLog({
    actorUserId: user.id,
    organizationId: organization.id,
    action: AUDIT_ACTIONS.AUTH_PASSWORD_CHANGED,
    resourceType: "user",
    resourceId: user.id,
    metadata: {},
  });

  return { ok: true, message: "Senha alterada com sucesso." };
}

export async function changeEmailAction(formData: FormData): Promise<ActionState> {
  const parsed = changeEmailSchema.safeParse({
    newEmail: getFormString(formData, "newEmail"),
    currentPassword: getFormString(formData, "currentPassword"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionState(auth.error);
  }

  const { user, organization } = auth.context;
  const currentEmail = (user.email ?? "").trim().toLowerCase();

  if (!currentEmail) {
    logger.error("profile.change_email_missing_email", { userId: user.id });
    return toActionState(new AppError("UNAUTHENTICATED"));
  }

  if (parsed.data.newEmail.toLowerCase() === currentEmail) {
    return {
      ok: false,
      fieldErrors: { newEmail: ["Informe um e-mail diferente do atual."] },
    };
  }

  const reauth = await reauthenticate(auth.supabase, user.email ?? "", parsed.data.currentPassword);

  if (!reauth.ok) {
    if (reauth.invalidPassword) {
      logger.warn("profile.email_reauth_failed", {
        userId: user.id,
        errorCode: "INVALID_CREDENTIALS",
      });
      return {
        ok: false,
        fieldErrors: { currentPassword: ["Senha atual incorreta."] },
      };
    }

    logger.error("profile.email_reauth_failed", {
      userId: user.id,
      errorCode: reauth.error.code,
    });
    captureProfileException(reauth.error, reauth.error.code);
    return toActionState(reauth.error);
  }

  let appUrl: string;

  try {
    appUrl = getServerEnv().APP_URL;
  } catch (error) {
    logger.error("profile.change_email_config_error", describeError(error));
    captureProfileException(error, "SERVICE_UNAVAILABLE");
    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: error }));
  }

  const { error: updateError } = await auth.supabase.auth.updateUser(
    { email: parsed.data.newEmail },
    { emailRedirectTo: `${appUrl}/auth/callback?next=/perfil` },
  );

  if (updateError) {
    const appError = mapAuthError(updateError, "email_change");

    if (appError.code === "VALIDATION_ERROR") {
      logger.warn("profile.email_change_failed", {
        userId: user.id,
        errorCode: appError.code,
      });
    } else {
      logger.error("profile.email_change_failed", {
        userId: user.id,
        errorCode: appError.code,
        ...describeError(updateError),
      });
      captureProfileException(updateError, appError.code);
    }

    return toActionState(appError);
  }

  // Auditoria sem armazenar o e-mail (RN-12 / RI-11).
  await writeAuditLog({
    actorUserId: user.id,
    organizationId: organization.id,
    action: AUDIT_ACTIONS.PROFILE_EMAIL_CHANGE_REQUESTED,
    resourceType: "user",
    resourceId: user.id,
    metadata: {},
  });

  revalidatePath("/perfil");

  return {
    ok: true,
    message:
      "Solicitação registrada. Enviamos instruções de confirmação para o endereço atual e para o novo endereço. O e-mail atual continua ativo até a confirmação.",
  };
}

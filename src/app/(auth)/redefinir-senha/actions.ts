"use server";

import { redirect } from "next/navigation";

import { AppError, mapAuthError, toActionState, type ActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";

export async function resetPasswordAction(formData: FormData): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({
    password: getFormString(formData, "password"),
    confirmPassword: getFormString(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;

  try {
    supabase = await createSupabaseServerClient();
  } catch (error) {
    logger.error("auth.password_reset_config_error", describeError(error));
    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: error }));
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    logger.warn("auth.password_reset_without_session", {
      errorCode: "TOKEN_INVALID",
      ...describeError(userError ?? new Error("Sem sessão de recuperação")),
    });
    return toActionState(new AppError("TOKEN_INVALID"));
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (updateError) {
    const appError = mapAuthError(updateError, "password_reset");
    logger.warn("auth.password_reset_failed", {
      errorCode: appError.code,
      ...describeError(updateError),
    });
    return toActionState(appError);
  }

  const user = userData.user;
  let organizationId: string | null = null;

  try {
    const { data: membership } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const row = membership as unknown as { organization_id?: string } | null;
    organizationId = row?.organization_id ?? null;
  } catch {
    // Auditoria usa organização quando disponível.
  }

  await writeAuditLog({
    actorUserId: user.id,
    organizationId,
    action: AUDIT_ACTIONS.AUTH_PASSWORD_RESET_COMPLETED,
    resourceType: "user",
    resourceId: user.id,
    metadata: {},
  });

  redirect("/painel");
}

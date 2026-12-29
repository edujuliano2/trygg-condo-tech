"use server";

import { redirect } from "next/navigation";

import { AppError, mapAuthError, toActionState, type ActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/utils";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { signInSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";

export async function signInAction(formData: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({
    email: getFormString(formData, "email"),
    password: getFormString(formData, "password"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const safeNext = safeRedirectPath(getFormString(formData, "next"), "/painel");

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;

  try {
    supabase = await createSupabaseServerClient();
  } catch (error) {
    logger.error("auth.login_config_error", describeError(error));
    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: error }));
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInError) {
    const appError = mapAuthError(signInError, "login");

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "RATE_LIMITED") {
      logger.error("auth.login_failed", {
        errorCode: appError.code,
        ...describeError(signInError),
      });
    } else {
      logger.warn("auth.login_failed", {
        errorCode: appError.code,
        ...describeError(signInError),
      });
    }

    return toActionState(appError);
  }

  // Validação de identidade no servidor sempre via getUser() (ADR-005).
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    logger.error("auth.login_user_lookup_failed", {
      errorCode: "UNAUTHENTICATED",
      ...describeError(userError ?? new Error("getUser retornou usuário nulo")),
    });

    try {
      await supabase.auth.signOut();
    } catch {
      // Melhor esforço: evita manter sessão parcial.
    }

    return toActionState(new AppError("SERVICE_UNAVAILABLE", { cause: userError }));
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
    // Auditoria de login usa organização quando disponível; não bloqueia o login.
  }

  await writeAuditLog({
    actorUserId: user.id,
    organizationId,
    action: AUDIT_ACTIONS.AUTH_LOGIN,
    resourceType: "user",
    resourceId: user.id,
    metadata: {},
  });

  redirect(safeNext);
}

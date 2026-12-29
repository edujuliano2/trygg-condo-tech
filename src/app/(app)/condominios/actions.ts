"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { ERROR_MESSAGES, toActionState, toAppError, type ActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import {
  condominiumSchema,
  normalizeCondominiumAddress,
  updateCondominiumSchema,
} from "@/lib/validation/condominium";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import { createCondominium, updateCondominium } from "@/server/condominiums/service";

function captureCondominiumException(error: unknown, errorCode: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "condominiums", errorCode },
    });
  } catch {
    // Sentry indisponível não altera o fluxo de resposta.
  }
}

export async function createCondominiumAction(formData: FormData): Promise<ActionState> {
  const parsed = condominiumSchema.safeParse({
    name: getFormString(formData, "name"),
    address: getFormString(formData, "address"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionState(auth.error);
  }

  // O organization_id vem exclusivamente do contexto autenticado (nunca do formulário/URL).
  const organizationId = auth.context.organization.id;

  let createdId: string;

  try {
    createdId = await createCondominium(auth.supabase, organizationId, {
      name: parsed.data.name,
      address: normalizeCondominiumAddress(parsed.data.address),
    });
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "CONFLICT" && appError.fieldErrors) {
      logger.warn("condominium.create_conflict", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
      return { ok: false, fieldErrors: appError.fieldErrors };
    }

    if (appError.code === "FORBIDDEN" || appError.code === "VALIDATION_ERROR") {
      logger.warn("condominium.create_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
    } else {
      logger.error("condominium.create_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureCondominiumException(error, appError.code);
    }

    return toActionState(appError);
  }

  revalidatePath("/condominios");

  redirect(`/condominios/${createdId}`);
}

export async function updateCondominiumAction(formData: FormData): Promise<ActionState> {
  const parsed = updateCondominiumSchema.safeParse({
    id: getFormString(formData, "id"),
    name: getFormString(formData, "name"),
    address: getFormString(formData, "address"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionState(auth.error);
  }

  const organizationId = auth.context.organization.id;
  let updated: boolean;

  try {
    updated = await updateCondominium(auth.supabase, organizationId, parsed.data.id, {
      name: parsed.data.name,
      address: normalizeCondominiumAddress(parsed.data.address),
    });
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "CONFLICT" && appError.fieldErrors) {
      logger.warn("condominium.update_conflict", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
      return { ok: false, fieldErrors: appError.fieldErrors };
    }

    if (appError.code === "FORBIDDEN" || appError.code === "VALIDATION_ERROR") {
      logger.warn("condominium.update_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
    } else {
      logger.error("condominium.update_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureCondominiumException(error, appError.code);
    }

    return toActionState(appError);
  }

  if (!updated) {
    // Não revela se o condomínio existe em outra organização (ER-05).
    logger.warn("security.access_denied", {
      userId: auth.context.user.id,
      organizationId,
      action: "update_condominium",
      errorCode: "NOT_FOUND",
    });

    await writeAuditLog({
      actorUserId: auth.context.user.id,
      organizationId,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: parsed.data.id,
      metadata: {
        operation: "update_condominium",
        attempted_resource_type: "condominium",
        attempted_resource_id: parsed.data.id,
        reason: "not_found_or_forbidden",
      },
    });

    return { ok: false, formError: ERROR_MESSAGES.NOT_FOUND };
  }

  revalidatePath("/condominios");
  revalidatePath(`/condominios/${parsed.data.id}`);

  return { ok: true, message: "Condomínio atualizado com sucesso." };
}

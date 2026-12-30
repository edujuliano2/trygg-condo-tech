"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { getMinuteAiConfig } from "@/lib/ai/config";
import { AppError, toActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import {
  generateMinuteSchema,
  minuteActionIdsSchema,
  updateMinuteDraftSchema,
} from "@/lib/validation/minute";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import {
  approveMinuteRecord,
  deleteMinuteRecord,
  generateMinute,
  getMinuteDetail,
  startMinuteRevision,
  updateMinuteDraft,
} from "@/server/minutes/service";
import type { MinuteActionState } from "@/server/minutes/types";
import { getCondominiumForOrganization } from "@/server/documents/service";

function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  operation: string;
  resourceType: "condominium" | "meeting_minute";
  resourceId: string;
}): Promise<boolean> {
  logger.warn("security.access_denied", {
    userId: params.actorUserId,
    organizationId: params.organizationId,
    action: params.operation,
    errorCode: "NOT_FOUND",
  });

  return writeAuditLog({
    actorUserId: params.actorUserId,
    organizationId: params.organizationId,
    action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    metadata: {
      operation: params.operation,
      attempted_resource_type: params.resourceType,
      attempted_resource_id: params.resourceId,
      reason: "not_found_or_forbidden",
    },
  });
}

function captureException(error: unknown, errorCode: string, operation: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "minutes", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

function toActionError(error: AppError): MinuteActionState {
  return { ...toActionState(error), ok: false };
}

function parseOptionalLockVersion(raw: string): number | undefined {
  if (!raw.trim()) {
    return undefined;
  }

  const number = Number.parseInt(raw, 10);
  return Number.isFinite(number) && number >= 1 ? number : Number.NaN;
}

function parseJsonArrayField(formData: FormData, key: string): unknown[] | null {
  const raw = getFormString(formData, key).trim();

  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function generateMinuteAction(formData: FormData): Promise<MinuteActionState> {
  const minuteIdRaw = getFormString(formData, "minuteId").trim();
  const lockRaw = getFormString(formData, "expectedLockVersion");
  const expectedLockVersion = parseOptionalLockVersion(lockRaw);
  const participants = parseJsonArrayField(formData, "participants");
  const agendaItems = parseJsonArrayField(formData, "agendaItems");

  if (participants === null || agendaItems === null) {
    return {
      ok: false,
      fieldErrors: {
        ...(participants === null
          ? { participants: ["Dados de participantes inválidos. Revise o formulário."] }
          : {}),
        ...(agendaItems === null
          ? { agendaItems: ["Dados de pautas inválidos. Revise o formulário."] }
          : {}),
      },
    };
  }

  const parsed = generateMinuteSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    minuteId: minuteIdRaw ? minuteIdRaw : undefined,
    expectedLockVersion,
    meetingType: getFormString(formData, "meetingType"),
    meetingTypeOther: getFormString(formData, "meetingTypeOther"),
    meetingDate: getFormString(formData, "meetingDate"),
    meetingTime: getFormString(formData, "meetingTime"),
    location: getFormString(formData, "location"),
    participants,
    agendaItems,
    deliberations: getFormString(formData, "deliberations"),
    notes: getFormString(formData, "notes"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, minuteId } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "generate_minute",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    if (minuteId) {
      const existing = await getMinuteDetail(auth.supabase, condominiumId, minuteId);

      if (!existing) {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "generate_minute_version",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
        return { ok: false, formError: "Ata não encontrada." };
      }
    }

    const config = getMinuteAiConfig();
    const outcome = await generateMinute({
      supabase: auth.supabase,
      condominiumId,
      condominiumName: condominium.name,
      userId,
      organizationId,
      minuteId,
      expectedLockVersion: parsed.data.expectedLockVersion,
      meeting: {
        meetingType: parsed.data.meetingType,
        meetingTypeOther: parsed.data.meetingTypeOther ?? null,
        meetingDate: parsed.data.meetingDate,
        meetingTime: parsed.data.meetingTime,
        location: parsed.data.location,
        participants: parsed.data.participants,
        agendaItems: parsed.data.agendaItems,
        deliberations: parsed.data.deliberations,
        notes: parsed.data.notes,
      },
      dependencies: { config },
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND" && minuteId) {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "generate_minute_version",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/atas`);
    revalidatePath(`/condominios/${condominiumId}/atas/${outcome.minuteId}`);

    return {
      ok: true,
      minuteId: outcome.minuteId,
      versionNumber: outcome.versionNumber,
      lockVersion: outcome.lockVersion,
      message: minuteId
        ? "Nova versão gerada e salva como rascunho."
        : "Ata gerada e salva como rascunho.",
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("minutes.generate_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "MINUTE_GENERATE_FAILED",
      ...describeError(error),
    });
    captureException(error, "MINUTE_GENERATE_FAILED", "generate");
    return {
      ok: false,
      formError: "Não foi possível gerar a ata agora. Tente novamente em instantes.",
    };
  }
}

export async function saveMinuteDraftAction(formData: FormData): Promise<MinuteActionState> {
  const parsed = updateMinuteDraftSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    minuteId: getFormString(formData, "minuteId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
    title: getFormString(formData, "title"),
    body: getFormString(formData, "body"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, minuteId, expectedLockVersion, title, body } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "save_minute",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await updateMinuteDraft(auth.supabase, {
      minuteId,
      condominiumId,
      expectedLockVersion,
      title,
      body,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "save_minute",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/atas`);
    revalidatePath(`/condominios/${condominiumId}/atas/${minuteId}`);

    return {
      ok: true,
      message: outcome.message,
      lockVersion: outcome.lockVersion,
      versionNumber: outcome.versionNumber,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("minutes.save_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "MINUTE_SAVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível salvar o rascunho agora. Tente novamente em instantes.",
    };
  }
}

export async function startMinuteRevisionAction(formData: FormData): Promise<MinuteActionState> {
  const parsed = minuteActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    minuteId: getFormString(formData, "minuteId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
  });

  if (!parsed.success || !parsed.data.expectedLockVersion) {
    return {
      ok: false,
      fieldErrors: parsed.success
        ? { expectedLockVersion: ["Versão de controle inválida."] }
        : fieldErrorsFromZod(parsed.error),
    };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, minuteId, expectedLockVersion } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "start_minute_revision",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await startMinuteRevision(auth.supabase, {
      minuteId,
      condominiumId,
      expectedLockVersion,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "start_minute_revision",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/atas`);
    revalidatePath(`/condominios/${condominiumId}/atas/${minuteId}`);

    return {
      ok: true,
      message: outcome.message,
      lockVersion: outcome.lockVersion,
      versionNumber: outcome.versionNumber,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("minutes.revision_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "MINUTE_REVISION_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível iniciar a edição agora. Tente novamente em instantes.",
    };
  }
}

export async function approveMinuteAction(formData: FormData): Promise<MinuteActionState> {
  const parsed = minuteActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    minuteId: getFormString(formData, "minuteId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
  });

  if (!parsed.success || !parsed.data.expectedLockVersion) {
    return {
      ok: false,
      fieldErrors: parsed.success
        ? { expectedLockVersion: ["Versão de controle inválida."] }
        : fieldErrorsFromZod(parsed.error),
    };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, minuteId, expectedLockVersion } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "approve_minute",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await approveMinuteRecord(auth.supabase, {
      minuteId,
      condominiumId,
      expectedLockVersion,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "approve_minute",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/atas`);
    revalidatePath(`/condominios/${condominiumId}/atas/${minuteId}`);

    return { ok: true, message: outcome.message, lockVersion: outcome.lockVersion };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("minutes.approve_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "MINUTE_APPROVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível aprovar a ata agora. Tente novamente em instantes.",
    };
  }
}

export async function deleteMinuteAction(formData: FormData): Promise<MinuteActionState> {
  const parsed = minuteActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    minuteId: getFormString(formData, "minuteId"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, minuteId } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "delete_minute",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await deleteMinuteRecord(auth.supabase, { minuteId, condominiumId });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "delete_minute",
          resourceType: "meeting_minute",
          resourceId: minuteId,
        });
      }

      return { ok: false, formError: outcome.message };
    }

    revalidatePath(`/condominios/${condominiumId}/atas`);

    return { ok: true, message: outcome.message };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("minutes.delete_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "MINUTE_DELETE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível excluir a ata agora. Tente novamente em instantes.",
    };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { getAnnouncementAiConfig } from "@/lib/ai/config";
import { AppError, toActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import {
  announcementActionIdsSchema,
  generateAnnouncementSchema,
  updateAnnouncementDraftSchema,
} from "@/lib/validation/announcement";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import {
  approveAnnouncementRecord,
  deleteAnnouncementRecord,
  generateAnnouncement,
  getAnnouncementDetail,
  startAnnouncementRevision,
  updateAnnouncementDraft,
} from "@/server/announcements/service";
import type { AnnouncementActionState } from "@/server/announcements/types";
import { getCondominiumForOrganization } from "@/server/documents/service";

function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  operation: string;
  resourceType: "condominium" | "announcement";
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
      tags: { feature: "announcements", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

function toActionError(error: AppError): AnnouncementActionState {
  return { ...toActionState(error), ok: false };
}

function parseOptionalLockVersion(raw: string): number | undefined {
  if (!raw.trim()) {
    return undefined;
  }

  const number = Number.parseInt(raw, 10);
  return Number.isFinite(number) && number >= 1 ? number : Number.NaN;
}

export async function generateAnnouncementAction(
  formData: FormData,
): Promise<AnnouncementActionState> {
  const announcementIdRaw = getFormString(formData, "announcementId").trim();
  const lockRaw = getFormString(formData, "expectedLockVersion");
  const expectedLockVersion = parseOptionalLockVersion(lockRaw);

  const parsed = generateAnnouncementSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    announcementId: announcementIdRaw ? announcementIdRaw : undefined,
    expectedLockVersion,
    solicitation: getFormString(formData, "solicitation"),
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
  const { condominiumId, announcementId, solicitation } = parsed.data;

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
        operation: "generate_announcement",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    if (announcementId) {
      const existing = await getAnnouncementDetail(auth.supabase, condominiumId, announcementId);

      if (!existing) {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "generate_announcement_version",
          resourceType: "announcement",
          resourceId: announcementId,
        });
        return { ok: false, formError: "Comunicado não encontrado." };
      }
    }

    const config = getAnnouncementAiConfig();
    const outcome = await generateAnnouncement({
      supabase: auth.supabase,
      condominiumId,
      condominiumName: condominium.name,
      userId,
      organizationId,
      announcementId,
      expectedLockVersion: parsed.data.expectedLockVersion,
      solicitation,
      dependencies: { config },
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND" && announcementId) {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "generate_announcement_version",
          resourceType: "announcement",
          resourceId: announcementId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/comunicados`);
    revalidatePath(`/condominios/${condominiumId}/comunicados/${outcome.announcementId}`);

    return {
      ok: true,
      announcementId: outcome.announcementId,
      versionNumber: outcome.versionNumber,
      lockVersion: outcome.lockVersion,
      message: announcementId
        ? "Nova versão gerada e salva como rascunho."
        : "Comunicado gerado e salvo como rascunho.",
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("announcements.generate_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "ANNOUNCEMENT_GENERATE_FAILED",
      ...describeError(error),
    });
    captureException(error, "ANNOUNCEMENT_GENERATE_FAILED", "generate");
    return {
      ok: false,
      formError: "Não foi possível gerar o comunicado agora. Tente novamente em instantes.",
    };
  }
}

export async function saveAnnouncementDraftAction(
  formData: FormData,
): Promise<AnnouncementActionState> {
  const parsed = updateAnnouncementDraftSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    announcementId: getFormString(formData, "announcementId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
    title: getFormString(formData, "title"),
    subject: getFormString(formData, "subject"),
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
  const { condominiumId, announcementId, expectedLockVersion, title, subject, body } = parsed.data;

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
        operation: "save_announcement",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await updateAnnouncementDraft(auth.supabase, {
      announcementId,
      condominiumId,
      expectedLockVersion,
      title,
      subject,
      body,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "save_announcement",
          resourceType: "announcement",
          resourceId: announcementId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/comunicados`);
    revalidatePath(`/condominios/${condominiumId}/comunicados/${announcementId}`);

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

    logger.error("announcements.save_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "ANNOUNCEMENT_SAVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível salvar o rascunho agora. Tente novamente em instantes.",
    };
  }
}

export async function startAnnouncementRevisionAction(
  formData: FormData,
): Promise<AnnouncementActionState> {
  const parsed = announcementActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    announcementId: getFormString(formData, "announcementId"),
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
  const { condominiumId, announcementId, expectedLockVersion } = parsed.data;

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
        operation: "start_announcement_revision",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await startAnnouncementRevision(auth.supabase, {
      announcementId,
      condominiumId,
      expectedLockVersion,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "start_announcement_revision",
          resourceType: "announcement",
          resourceId: announcementId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/comunicados`);
    revalidatePath(`/condominios/${condominiumId}/comunicados/${announcementId}`);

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

    logger.error("announcements.revision_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "ANNOUNCEMENT_REVISION_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível iniciar a edição agora. Tente novamente em instantes.",
    };
  }
}

export async function approveAnnouncementAction(
  formData: FormData,
): Promise<AnnouncementActionState> {
  const parsed = announcementActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    announcementId: getFormString(formData, "announcementId"),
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
  const { condominiumId, announcementId, expectedLockVersion } = parsed.data;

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
        operation: "approve_announcement",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await approveAnnouncementRecord(auth.supabase, {
      announcementId,
      condominiumId,
      expectedLockVersion,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "approve_announcement",
          resourceType: "announcement",
          resourceId: announcementId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidatePath(`/condominios/${condominiumId}/comunicados`);
    revalidatePath(`/condominios/${condominiumId}/comunicados/${announcementId}`);

    return { ok: true, message: outcome.message, lockVersion: outcome.lockVersion };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("announcements.approve_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "ANNOUNCEMENT_APPROVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível aprovar o comunicado agora. Tente novamente em instantes.",
    };
  }
}

export async function deleteAnnouncementAction(
  formData: FormData,
): Promise<AnnouncementActionState> {
  const parsed = announcementActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    announcementId: getFormString(formData, "announcementId"),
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
  const { condominiumId, announcementId } = parsed.data;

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
        operation: "delete_announcement",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await deleteAnnouncementRecord(auth.supabase, {
      announcementId,
      condominiumId,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "delete_announcement",
          resourceType: "announcement",
          resourceId: announcementId,
        });
      }

      return { ok: false, formError: outcome.message };
    }

    revalidatePath(`/condominios/${condominiumId}/comunicados`);

    return { ok: true, message: outcome.message };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("announcements.delete_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "ANNOUNCEMENT_DELETE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível excluir o comunicado agora. Tente novamente em instantes.",
    };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import {
  MAX_ORGANIZATION_STORAGE_BYTES,
  buildDocumentStoragePath,
  getCanonicalExtension,
  isValidDocumentStoragePath,
  resolveAllowedDocumentType,
} from "@/lib/documents/file-types";
import { AppError, toActionState, toAppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import {
  confirmDocumentUploadSchema,
  documentActionIdsSchema,
  normalizeDocumentDescription,
  prepareDocumentUploadSchema,
  resolveDocumentTitle,
} from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import {
  createDocumentRecord,
  getCondominiumForOrganization,
  getDocumentForCondominium,
  getOrganizationStorageUsage,
} from "@/server/documents/service";
import {
  createSignedDownloadUrl,
  createSignedUploadUrl,
  removeDocumentObject,
  verifyStoredDocumentObject,
} from "@/server/documents/storage";
import type {
  ActionErrorState,
  ConfirmUploadResult,
  DocumentDownloadResult,
  PrepareUploadResult,
} from "@/server/documents/types";

function toActionError(error: AppError): ActionErrorState {
  return { ...toActionState(error), ok: false };
}

function captureDocumentException(error: unknown, errorCode: string, operation: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "documents", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

async function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  operation: string;
  resourceType: "condominium" | "document";
  resourceId: string;
}) {
  logger.warn("security.access_denied", {
    userId: params.actorUserId,
    organizationId: params.organizationId,
    action: params.operation,
    errorCode: "NOT_FOUND",
  });

  await writeAuditLog({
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

export async function prepareDocumentUploadAction(
  formData: FormData,
): Promise<PrepareUploadResult> {
  const parsed = prepareDocumentUploadSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    title: getFormString(formData, "title"),
    description: getFormString(formData, "description"),
    originalFilename: getFormString(formData, "originalFilename"),
    mimeType: getFormString(formData, "mimeType"),
    sizeBytes: getFormString(formData, "sizeBytes"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const allowedType = resolveAllowedDocumentType(
    parsed.data.originalFilename,
    parsed.data.mimeType,
  );
  const extension = getCanonicalExtension(parsed.data.originalFilename);

  if (!allowedType || !extension) {
    return toActionError(new AppError("FILE_TYPE_NOT_ALLOWED"));
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const condominiumId = parsed.data.condominiumId;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "prepare_document_upload",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const usage = await getOrganizationStorageUsage(auth.supabase, organizationId);

    if (usage + parsed.data.sizeBytes > MAX_ORGANIZATION_STORAGE_BYTES) {
      return toActionError(new AppError("STORAGE_QUOTA_EXCEEDED"));
    }

    const documentId = crypto.randomUUID();
    const storagePath = buildDocumentStoragePath({
      organizationId,
      condominiumId,
      documentId,
      extension,
    });
    const signedUpload = await createSignedUploadUrl(auth.supabase, storagePath);

    return {
      ok: true,
      upload: {
        documentId,
        storagePath,
        token: signedUpload.token,
        signedUrl: signedUpload.signedUrl,
        title: resolveDocumentTitle(parsed.data.title, parsed.data.originalFilename),
        description: normalizeDocumentDescription(parsed.data.description),
        originalFilename: parsed.data.originalFilename,
        mimeType: allowedType.mimeType,
        extension,
        sizeBytes: parsed.data.sizeBytes,
      },
    };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.prepare_upload_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "prepare_upload");
    }

    return toActionError(appError);
  }
}

export async function confirmDocumentUploadAction(
  formData: FormData,
): Promise<ConfirmUploadResult> {
  const parsed = confirmDocumentUploadSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    documentId: getFormString(formData, "documentId"),
    storagePath: getFormString(formData, "storagePath"),
    title: getFormString(formData, "title"),
    description: getFormString(formData, "description"),
    originalFilename: getFormString(formData, "originalFilename"),
    mimeType: getFormString(formData, "mimeType"),
    sizeBytes: getFormString(formData, "sizeBytes"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const allowedType = resolveAllowedDocumentType(
    parsed.data.originalFilename,
    parsed.data.mimeType,
  );
  const extension = getCanonicalExtension(parsed.data.originalFilename);

  if (!allowedType || !extension) {
    return toActionError(new AppError("FILE_TYPE_NOT_ALLOWED"));
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const { condominiumId, documentId, storagePath } = parsed.data;

  if (
    !isValidDocumentStoragePath(storagePath, {
      organizationId,
      condominiumId,
      documentId,
      extension,
    })
  ) {
    logger.warn("document.invalid_storage_path", {
      userId: auth.context.user.id,
      organizationId,
      errorCode: "UPLOAD_CONFIRMATION_FAILED",
    });
    return toActionError(new AppError("UPLOAD_CONFIRMATION_FAILED"));
  }

  let inserted = false;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "confirm_document_upload",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      await removeDocumentObject(auth.supabase, storagePath);
      return toActionError(new AppError("NOT_FOUND"));
    }

    const usage = await getOrganizationStorageUsage(auth.supabase, organizationId);

    if (usage + parsed.data.sizeBytes > MAX_ORGANIZATION_STORAGE_BYTES) {
      await removeDocumentObject(auth.supabase, storagePath);
      return toActionError(new AppError("STORAGE_QUOTA_EXCEEDED"));
    }

    await verifyStoredDocumentObject(auth.supabase, storagePath, {
      extension,
      mimeType: allowedType.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });

    await createDocumentRecord(auth.supabase, {
      condominiumId,
      title: resolveDocumentTitle(parsed.data.title, parsed.data.originalFilename),
      description: normalizeDocumentDescription(parsed.data.description),
      storagePath,
      originalFilename: parsed.data.originalFilename,
      mimeType: allowedType.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });

    inserted = true;
  } catch (error) {
    const appError = toAppError(error);

    if (!inserted) {
      await removeDocumentObject(auth.supabase, storagePath);
    }

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.confirm_upload_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "confirm_upload");
    } else {
      logger.warn("document.confirm_upload_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
    }

    return toActionError(appError);
  }

  revalidatePath(`/condominios/${condominiumId}/documentos`);

  return {
    ok: true,
    documentId,
    message: "Documento enviado com sucesso.",
  };
}

export async function requestDocumentDownloadAction(
  formData: FormData,
): Promise<DocumentDownloadResult> {
  const parsed = documentActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    documentId: getFormString(formData, "documentId"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;

  try {
    const result = await getDocumentForCondominium(
      auth.supabase,
      organizationId,
      parsed.data.condominiumId,
      parsed.data.documentId,
    );

    if (!result) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "download_document",
        resourceType: "document",
        resourceId: parsed.data.documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    const url = await createSignedDownloadUrl(
      auth.supabase,
      result.document.storage_path,
      result.document.original_filename,
    );

    await writeAuditLog({
      actorUserId: auth.context.user.id,
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_DOWNLOADED,
      resourceType: "document",
      resourceId: result.document.id,
      metadata: {},
    });

    return { ok: true, url };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.download_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "download_document");
    }

    return toActionError(appError);
  }
}

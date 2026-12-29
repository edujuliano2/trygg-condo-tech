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
import {
  isIndexableMimeType,
  isIndexingStale,
  normalizeIndexingStatus,
} from "@/lib/indexing/status";
import { describeError, logger } from "@/lib/logger";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import {
  confirmDocumentReplaceSchema,
  confirmDocumentUploadSchema,
  documentActionIdsSchema,
  normalizeDocumentDescription,
  prepareDocumentReplaceSchema,
  prepareDocumentUploadSchema,
  resolveDocumentTitle,
} from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import {
  createDocumentRecord,
  deleteDocumentRecord,
  getCondominiumForOrganization,
  getDocumentForCondominium,
  getOrganizationStorageUsage,
  updateDocumentFileRecord,
} from "@/server/documents/service";
import {
  createSignedDownloadUrl,
  createSignedUploadUrl,
  removeDocumentObject,
  verifyStoredDocumentObject,
} from "@/server/documents/storage";
import type {
  ActionErrorState,
  ConfirmReplaceResult,
  ConfirmUploadResult,
  DeleteDocumentResult,
  DocumentDownloadResult,
  PrepareReplaceResult,
  PrepareUploadResult,
  RetryIndexingResult,
} from "@/server/documents/types";
import { scheduleDocumentIndexing } from "@/server/indexing/service";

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

interface SessionCapableSupabaseClient {
  auth: {
    getSession: () => Promise<{
      data: { session: { access_token?: string } | null };
    }>;
  };
}

/**
 * Agenda a indexação (via `after()`) para documentos indexáveis, capturando o
 * JWT da sessão antes da resposta. Qualquer falha no agendamento é registrada
 * sem quebrar a operação principal (o documento fica `pending` e pode ser
 * reindexado manualmente).
 */
async function scheduleIndexingForDocument(params: {
  supabase: SessionCapableSupabaseClient;
  condominiumId: string;
  documentId: string;
  mimeType: string;
  userId: string;
  organizationId: string;
}): Promise<void> {
  if (!isIndexableMimeType(params.mimeType)) {
    return;
  }

  try {
    const { data } = await params.supabase.auth.getSession();
    const accessToken = data.session?.access_token;

    if (!accessToken) {
      logger.warn("document.indexing_schedule_skipped", {
        userId: params.userId,
        organizationId: params.organizationId,
        condominiumId: params.condominiumId,
        documentId: params.documentId,
        action: "schedule_document_indexing",
        errorCode: "MISSING_SESSION_TOKEN",
      });
      return;
    }

    scheduleDocumentIndexing({
      condominiumId: params.condominiumId,
      documentId: params.documentId,
      userId: params.userId,
      accessToken,
    });
  } catch (error) {
    logger.warn("document.indexing_schedule_skipped", {
      userId: params.userId,
      organizationId: params.organizationId,
      condominiumId: params.condominiumId,
      documentId: params.documentId,
      action: "schedule_document_indexing",
      errorCode: "SCHEDULE_FAILED",
      ...describeError(error),
    });
  }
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
  let persistedDocumentId = documentId;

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

    const createdDocument = await createDocumentRecord(auth.supabase, {
      id: documentId,
      condominiumId,
      title: resolveDocumentTitle(parsed.data.title, parsed.data.originalFilename),
      description: normalizeDocumentDescription(parsed.data.description),
      storagePath,
      originalFilename: parsed.data.originalFilename,
      mimeType: allowedType.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });

    inserted = true;
    persistedDocumentId = createdDocument.id;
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

  await scheduleIndexingForDocument({
    supabase: auth.supabase,
    condominiumId,
    documentId: persistedDocumentId,
    mimeType: allowedType.mimeType,
    userId: auth.context.user.id,
    organizationId,
  });

  revalidatePath(`/condominios/${condominiumId}/documentos`);

  return {
    ok: true,
    documentId: persistedDocumentId,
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

export async function prepareDocumentReplaceAction(
  formData: FormData,
): Promise<PrepareReplaceResult> {
  const parsed = prepareDocumentReplaceSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    documentId: getFormString(formData, "documentId"),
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
  const { condominiumId, documentId } = parsed.data;

  try {
    const result = await getDocumentForCondominium(
      auth.supabase,
      organizationId,
      condominiumId,
      documentId,
    );

    if (!result) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "prepare_document_replace",
        resourceType: "document",
        resourceId: documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    const usage = await getOrganizationStorageUsage(auth.supabase, organizationId);
    const projectedUsage = usage - result.document.size_bytes + parsed.data.sizeBytes;

    if (projectedUsage > MAX_ORGANIZATION_STORAGE_BYTES) {
      return toActionError(new AppError("STORAGE_QUOTA_EXCEEDED"));
    }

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
        title: result.document.title,
        description: result.document.description,
        originalFilename: parsed.data.originalFilename,
        mimeType: allowedType.mimeType,
        extension,
        sizeBytes: parsed.data.sizeBytes,
      },
    };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.prepare_replace_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "prepare_replace");
    }

    return toActionError(appError);
  }
}

export async function confirmDocumentReplaceAction(
  formData: FormData,
): Promise<ConfirmReplaceResult> {
  const parsed = confirmDocumentReplaceSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    documentId: getFormString(formData, "documentId"),
    storagePath: getFormString(formData, "storagePath"),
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
    logger.warn("document.invalid_replace_storage_path", {
      userId: auth.context.user.id,
      organizationId,
      errorCode: "UPLOAD_CONFIRMATION_FAILED",
    });
    return toActionError(new AppError("UPLOAD_CONFIRMATION_FAILED"));
  }

  try {
    const result = await getDocumentForCondominium(
      auth.supabase,
      organizationId,
      condominiumId,
      documentId,
    );

    if (!result) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "confirm_document_replace",
        resourceType: "document",
        resourceId: documentId,
      });
      await removeDocumentObject(auth.supabase, storagePath);
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    const usage = await getOrganizationStorageUsage(auth.supabase, organizationId);
    const projectedUsage = usage - result.document.size_bytes + parsed.data.sizeBytes;

    if (projectedUsage > MAX_ORGANIZATION_STORAGE_BYTES) {
      await removeDocumentObject(auth.supabase, storagePath);
      return toActionError(new AppError("STORAGE_QUOTA_EXCEEDED"));
    }

    await verifyStoredDocumentObject(auth.supabase, storagePath, {
      extension,
      mimeType: allowedType.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });

    const updated = await updateDocumentFileRecord(auth.supabase, condominiumId, documentId, {
      storagePath,
      originalFilename: parsed.data.originalFilename,
      mimeType: allowedType.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });

    if (!updated) {
      await removeDocumentObject(auth.supabase, storagePath);
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "confirm_document_replace",
        resourceType: "document",
        resourceId: documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    if (result.document.storage_path !== storagePath) {
      await removeDocumentObject(auth.supabase, result.document.storage_path);
    }

    await scheduleIndexingForDocument({
      supabase: auth.supabase,
      condominiumId,
      documentId,
      mimeType: allowedType.mimeType,
      userId: auth.context.user.id,
      organizationId,
    });

    revalidatePath(`/condominios/${condominiumId}/documentos`);
    revalidatePath(`/condominios/${condominiumId}/documentos/${documentId}`);

    return {
      ok: true,
      documentId,
      message: "Documento substituído com sucesso.",
    };
  } catch (error) {
    await removeDocumentObject(auth.supabase, storagePath);
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.confirm_replace_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "confirm_replace");
    } else {
      logger.warn("document.confirm_replace_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
      });
    }

    return toActionError(appError);
  }
}

export async function deleteDocumentAction(formData: FormData): Promise<DeleteDocumentResult> {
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
  const { condominiumId, documentId } = parsed.data;

  try {
    const result = await getDocumentForCondominium(
      auth.supabase,
      organizationId,
      condominiumId,
      documentId,
    );

    if (!result) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "delete_document",
        resourceType: "document",
        resourceId: documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    const deleted = await deleteDocumentRecord(auth.supabase, condominiumId, documentId);

    if (!deleted) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "delete_document",
        resourceType: "document",
        resourceId: documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    await removeDocumentObject(auth.supabase, result.document.storage_path);

    revalidatePath(`/condominios/${condominiumId}/documentos`);

    return { ok: true, message: "Documento excluído com sucesso." };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.delete_failed", {
        userId: auth.context.user.id,
        organizationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "delete_document");
    }

    return toActionError(appError);
  }
}

export async function retryDocumentIndexingAction(
  formData: FormData,
): Promise<RetryIndexingResult> {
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
  const { condominiumId, documentId } = parsed.data;

  try {
    const result = await getDocumentForCondominium(
      auth.supabase,
      organizationId,
      condominiumId,
      documentId,
    );

    if (!result) {
      await auditAccessDenied({
        actorUserId: auth.context.user.id,
        organizationId,
        operation: "retry_document_indexing",
        resourceType: "document",
        resourceId: documentId,
      });
      return toActionError(new AppError("DOCUMENT_NOT_FOUND"));
    }

    const document = result.document;

    if (!isIndexableMimeType(document.mime_type)) {
      return toActionError(new AppError("DOCUMENT_NOT_INDEXABLE"));
    }

    const status = normalizeIndexingStatus(document.indexing_status);

    if (status === "indexed") {
      return { ok: true, message: "Documento já está indexado." };
    }

    if (status === "indexing" && !isIndexingStale(status, document.indexing_started_at)) {
      return { ok: true, message: "A indexação já está em andamento." };
    }

    let accessToken: string | undefined;

    try {
      const { data } = await auth.supabase.auth.getSession();
      accessToken = data.session?.access_token;
    } catch {
      accessToken = undefined;
    }

    if (!accessToken) {
      logger.warn("document.indexing_schedule_skipped", {
        userId: auth.context.user.id,
        organizationId,
        condominiumId,
        documentId,
        action: "retry_document_indexing",
        errorCode: "MISSING_SESSION_TOKEN",
      });
      return toActionError(
        new AppError("SERVICE_UNAVAILABLE", {
          userMessage: "Não foi possível iniciar a indexação agora. Tente novamente em instantes.",
        }),
      );
    }

    scheduleDocumentIndexing({
      condominiumId,
      documentId,
      userId: auth.context.user.id,
      accessToken,
    });

    revalidatePath(`/condominios/${condominiumId}/documentos/${documentId}`);
    revalidatePath(`/condominios/${condominiumId}/documentos`);

    return { ok: true, message: "Indexação solicitada." };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("document.retry_indexing_failed", {
        userId: auth.context.user.id,
        organizationId,
        condominiumId,
        documentId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureDocumentException(error, appError.code, "retry_indexing");
    }

    return toActionError(appError);
  }
}

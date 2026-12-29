import "server-only";

import * as Sentry from "@sentry/nextjs";

import {
  DOCUMENT_BUCKET,
  MAX_FILE_SIZE_BYTES,
  SIGNED_DOWNLOAD_EXPIRES_IN_SECONDS,
  normalizeMimeType,
  validateMagicBytes,
  type DocumentExtension,
} from "@/lib/documents/file-types";
import { AppError, isAppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { fetchWithTimeout } from "@/lib/supabase/http";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function captureStorageError(error: unknown, event: string, errorCode: string) {
  logger.error(event, { errorCode, ...describeError(error) });
  try {
    Sentry.captureException(error, {
      tags: { feature: "documents", errorCode },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

function isNetworkStorageError(error: { message?: string } | null | undefined): boolean {
  const message = (error?.message ?? "").toLowerCase();
  return (
    message.includes("fetch failed") ||
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("econnrefused")
  );
}

export async function createSignedUploadUrl(
  supabase: ServerSupabaseClient,
  storagePath: string,
): Promise<{ path: string; token: string; signedUrl: string }> {
  try {
    const { data, error } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new AppError("STORAGE_UNAVAILABLE", {
        cause: error,
        internalMessage: "document.storage_signed_upload_failed",
      });
    }

    return { path: data.path, token: data.token, signedUrl: data.signedUrl };
  } catch (error) {
    const appError = isAppError(error)
      ? error
      : new AppError("STORAGE_UNAVAILABLE", { cause: error });
    captureStorageError(error, "document.storage_signed_upload_failed", appError.code);
    throw appError;
  }
}

export async function createSignedDownloadUrl(
  supabase: ServerSupabaseClient,
  storagePath: string,
  originalFilename: string,
): Promise<string> {
  try {
    const { data, error } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .createSignedUrl(storagePath, SIGNED_DOWNLOAD_EXPIRES_IN_SECONDS, {
        download: originalFilename,
      });

    if (error || !data?.signedUrl) {
      throw new AppError("STORAGE_UNAVAILABLE", {
        cause: error,
        internalMessage: "document.storage_signed_download_failed",
      });
    }

    return data.signedUrl;
  } catch (error) {
    const appError = isAppError(error)
      ? error
      : new AppError("STORAGE_UNAVAILABLE", { cause: error });
    captureStorageError(error, "document.storage_signed_download_failed", appError.code);
    throw appError;
  }
}

export async function getStoredObjectInfo(
  supabase: ServerSupabaseClient,
  storagePath: string,
): Promise<{ size: number | null; contentType: string | null } | null> {
  try {
    const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).info(storagePath);

    if (error) {
      if (isNetworkStorageError(error)) {
        throw new AppError("STORAGE_UNAVAILABLE", {
          cause: error,
          internalMessage: "document.storage_info_unavailable",
        });
      }

      logger.warn("document.storage_object_not_found", {
        errorCode: "UPLOAD_CONFIRMATION_FAILED",
      });
      return null;
    }

    if (!data) {
      return null;
    }

    const record = data as unknown as { size?: number; content_type?: string | null };

    return {
      size: typeof record.size === "number" ? record.size : null,
      contentType: typeof record.content_type === "string" ? record.content_type : null,
    };
  } catch (error) {
    if (isAppError(error)) {
      throw error;
    }
    captureStorageError(error, "document.storage_info_failed", "STORAGE_UNAVAILABLE");
    throw new AppError("STORAGE_UNAVAILABLE", { cause: error });
  }
}

async function readStoredObjectHead(
  supabase: ServerSupabaseClient,
  storagePath: string,
  byteLimit = 16384,
): Promise<Uint8Array> {
  try {
    const { data, error } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .createSignedUrl(storagePath, 30);

    if (error || !data?.signedUrl) {
      throw new AppError("STORAGE_UNAVAILABLE", {
        cause: error,
        internalMessage: "document.storage_head_signed_url_failed",
      });
    }

    const response = await fetchWithTimeout(data.signedUrl, {
      headers: { Range: `bytes=0-${byteLimit - 1}` },
    });

    if (!response.ok && response.status !== 206) {
      throw new AppError("STORAGE_UNAVAILABLE", {
        internalMessage: "document.storage_head_fetch_failed",
      });
    }

    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer.slice(0, byteLimit));
  } catch (error) {
    if (isAppError(error)) {
      throw error;
    }
    captureStorageError(error, "document.storage_head_failed", "STORAGE_UNAVAILABLE");
    throw new AppError("STORAGE_UNAVAILABLE", { cause: error });
  }
}

export interface VerifyStoredObjectExpected {
  extension: DocumentExtension;
  mimeType: string;
  sizeBytes: number;
}

export async function verifyStoredDocumentObject(
  supabase: ServerSupabaseClient,
  storagePath: string,
  expected: VerifyStoredObjectExpected,
): Promise<void> {
  const info = await getStoredObjectInfo(supabase, storagePath);

  if (!info) {
    throw new AppError("UPLOAD_CONFIRMATION_FAILED");
  }

  if (typeof info.size === "number") {
    if (info.size <= 0) {
      throw new AppError("FILE_CONTENT_MISMATCH");
    }

    if (info.size > MAX_FILE_SIZE_BYTES) {
      throw new AppError("FILE_TOO_LARGE");
    }

    if (info.size !== expected.sizeBytes) {
      throw new AppError("FILE_CONTENT_MISMATCH", {
        internalMessage: "document.size_mismatch",
      });
    }
  }

  if (info.contentType) {
    const storedMime = normalizeMimeType(info.contentType);

    if (
      storedMime &&
      storedMime !== "application/octet-stream" &&
      storedMime !== expected.mimeType
    ) {
      throw new AppError("FILE_CONTENT_MISMATCH", {
        internalMessage: "document.content_type_mismatch",
      });
    }
  }

  let head: Uint8Array;

  try {
    head = await readStoredObjectHead(supabase, storagePath);
  } catch (error) {
    if (isAppError(error) && error.code === "STORAGE_UNAVAILABLE") {
      throw error;
    }
    throw new AppError("STORAGE_UNAVAILABLE", { cause: error });
  }

  if (!validateMagicBytes(expected.extension, head)) {
    throw new AppError("FILE_CONTENT_MISMATCH", {
      internalMessage: "document.magic_bytes_mismatch",
    });
  }
}

export async function removeDocumentObject(
  supabase: ServerSupabaseClient,
  storagePath: string,
): Promise<boolean> {
  try {
    const { error } = await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);

    if (error) {
      captureStorageError(error, "document.storage_remove_failed", "STORAGE_CLEANUP_FAILED");
      return false;
    }

    return true;
  } catch (error) {
    captureStorageError(error, "document.storage_remove_failed", "STORAGE_CLEANUP_FAILED");
    return false;
  }
}

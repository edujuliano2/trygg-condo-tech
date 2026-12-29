import "server-only";

import { DOCUMENT_BUCKET, DOCUMENT_PAGE_SIZE } from "@/lib/documents/file-types";
import { AppError, mapDatabaseError } from "@/lib/errors";
import type { IndexingStatus } from "@/lib/indexing/status";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface CondominiumSummary {
  id: string;
  name: string;
}

export interface DocumentRow {
  id: string;
  condominium_id: string;
  title: string;
  description: string | null;
  storage_bucket: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  uploaded_by_name: string;
  indexing_status: IndexingStatus;
  indexing_error: string | null;
  indexing_started_at: string | null;
  indexed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type DocumentListItem = Omit<DocumentRow, "storage_bucket" | "storage_path">;

const DOCUMENT_SELECT =
  "id, condominium_id, title, description, storage_bucket, storage_path, original_filename, mime_type, size_bytes, uploaded_by, uploaded_by_name, indexing_status, indexing_error, indexing_started_at, indexed_at, created_at, updated_at";

const DOCUMENT_LIST_SELECT =
  "id, condominium_id, title, description, original_filename, mime_type, size_bytes, uploaded_by, uploaded_by_name, indexing_status, indexing_error, indexing_started_at, indexed_at, created_at, updated_at";

interface DatabaseErrorLike {
  code?: string;
  message?: string;
}

function mapDocumentError(error: DatabaseErrorLike, event: string): AppError {
  const message = (error.message ?? "").toLowerCase();

  if (message.includes("storage_quota_exceeded")) {
    const quota = new AppError("STORAGE_QUOTA_EXCEEDED", { cause: error });
    logger.warn(event, { errorCode: quota.code });
    return quota;
  }

  const mapped = mapDatabaseError(error);
  const appError =
    mapped.code === "UNKNOWN" ? new AppError("SERVICE_UNAVAILABLE", { cause: error }) : mapped;

  if (
    appError.code === "FORBIDDEN" ||
    appError.code === "VALIDATION_ERROR" ||
    appError.code === "CONFLICT"
  ) {
    logger.warn(event, { errorCode: appError.code });
  } else {
    logger.error(event, { errorCode: appError.code, ...describeError(error) });
  }

  return appError;
}

export async function getCondominiumForOrganization(
  supabase: ServerSupabaseClient,
  organizationId: string,
  condominiumId: string,
): Promise<CondominiumSummary | null> {
  const { data, error } = await supabase
    .from("condominiums")
    .select("id, name")
    .eq("id", condominiumId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    const appError = mapDocumentError(error, "document.condominium_query_failed");
    throw appError;
  }

  if (!data) {
    return null;
  }

  const row = data as unknown as Partial<CondominiumSummary>;

  if (typeof row.id !== "string" || typeof row.name !== "string") {
    return null;
  }

  return { id: row.id, name: row.name };
}

export async function listDocumentsForCondominium(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  options: { page?: number; pageSize?: number } = {},
): Promise<{ items: DocumentListItem[]; total: number; page: number; pageSize: number }> {
  const page =
    Number.isFinite(options.page) && (options.page ?? 0) >= 1 ? Math.floor(options.page ?? 1) : 1;
  const pageSize = Math.min(
    Math.max(Math.floor(options.pageSize ?? DOCUMENT_PAGE_SIZE) || DOCUMENT_PAGE_SIZE, 1),
    50,
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from("condominium_documents")
    .select(DOCUMENT_LIST_SELECT, { count: "exact" })
    .eq("condominium_id", condominiumId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    const appError = mapDocumentError(error, "document.list_failed");
    throw appError;
  }

  const items = (data ?? []) as unknown as DocumentListItem[];
  const total = typeof count === "number" ? count : items.length;

  return { items, total, page, pageSize };
}

export async function getDocumentForCondominium(
  supabase: ServerSupabaseClient,
  organizationId: string,
  condominiumId: string,
  documentId: string,
): Promise<{ condominium: CondominiumSummary; document: DocumentRow } | null> {
  const condominium = await getCondominiumForOrganization(supabase, organizationId, condominiumId);

  if (!condominium) {
    return null;
  }

  const { data, error } = await supabase
    .from("condominium_documents")
    .select(DOCUMENT_SELECT)
    .eq("id", documentId)
    .eq("condominium_id", condominiumId)
    .maybeSingle();

  if (error) {
    const appError = mapDocumentError(error, "document.load_failed");
    throw appError;
  }

  if (!data) {
    return null;
  }

  return { condominium, document: data as unknown as DocumentRow };
}

/**
 * Uso total da organização em bytes (soma dos size_bytes dos documentos).
 */
export async function getOrganizationStorageUsage(
  supabase: ServerSupabaseClient,
  organizationId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("condominiums")
    .select("condominium_documents(size_bytes)")
    .eq("organization_id", organizationId);

  if (error) {
    const appError = mapDocumentError(error, "document.usage_query_failed");
    throw appError;
  }

  const rows = (data ?? []) as unknown as Array<{
    condominium_documents?: Array<{ size_bytes?: unknown }>;
  }>;

  let total = 0;

  for (const row of rows) {
    for (const document of row.condominium_documents ?? []) {
      if (typeof document.size_bytes === "number" && Number.isFinite(document.size_bytes)) {
        total += document.size_bytes;
      } else if (typeof document.size_bytes === "string") {
        const parsed = Number(document.size_bytes);
        if (Number.isFinite(parsed)) {
          total += parsed;
        }
      }
    }
  }

  return total;
}

export interface CreateDocumentRecordInput {
  id: string;
  condominiumId: string;
  title: string;
  description: string | null;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
}

export async function createDocumentRecord(
  supabase: ServerSupabaseClient,
  input: CreateDocumentRecordInput,
): Promise<DocumentRow> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .insert({
      id: input.id,
      condominium_id: input.condominiumId,
      title: input.title,
      description: input.description,
      storage_bucket: DOCUMENT_BUCKET,
      storage_path: input.storagePath,
      original_filename: input.originalFilename,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
    })
    .select(DOCUMENT_SELECT)
    .single();

  if (error) {
    throw mapDocumentError(error, "document.create_failed");
  }

  if (!data) {
    logger.error("document.create_missing_row", {});
    throw new AppError("SERVICE_UNAVAILABLE");
  }

  return data as unknown as DocumentRow;
}

export interface UpdateDocumentFileInput {
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
}

export async function updateDocumentFileRecord(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  documentId: string,
  input: UpdateDocumentFileInput,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .update({
      storage_path: input.storagePath,
      original_filename: input.originalFilename,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
    })
    .eq("id", documentId)
    .eq("condominium_id", condominiumId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapDocumentError(error, "document.replace_failed");
  }

  return Boolean(data);
}

export async function deleteDocumentRecord(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  documentId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .delete()
    .eq("id", documentId)
    .eq("condominium_id", condominiumId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapDocumentError(error, "document.delete_failed");
  }

  return Boolean(data);
}

import "server-only";

import { AppError } from "@/lib/errors";
import { normalizeIndexingStatus, type IndexingStatus } from "@/lib/indexing/status";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface DashboardDocumentRow {
  id: string;
  condominium_id: string;
  title: string;
  indexing_status: IndexingStatus;
  created_at: string;
}

export interface DocumentStatusSummary {
  total: number;
  indexed: number;
  inProgress: number;
  failed: number;
  notIndexed: number;
}

export interface OrganizationDocumentsOverview extends DocumentStatusSummary {
  recent: DashboardDocumentRow[];
}

/**
 * Agrega contagens de documentos por estado (função pura, testável).
 */
export function summarizeDocumentStatuses(
  rows: ReadonlyArray<{ indexing_status?: unknown }>,
): DocumentStatusSummary {
  const summary: DocumentStatusSummary = {
    total: 0,
    indexed: 0,
    inProgress: 0,
    failed: 0,
    notIndexed: 0,
  };

  for (const row of rows) {
    const status = normalizeIndexingStatus(row.indexing_status);
    summary.total += 1;

    if (status === "indexed") {
      summary.indexed += 1;
    } else if (status === "pending" || status === "indexing") {
      summary.inProgress += 1;
    } else if (status === "failed") {
      summary.failed += 1;
    } else {
      summary.notIndexed += 1;
    }
  }

  return summary;
}

/**
 * Visão geral real dos documentos visíveis ao usuário (RLS por condomínio/
 * organização) + os mais recentes. Não cria funções/estruturas no banco.
 */
export async function getOrganizationDocumentsOverview(
  supabase: ServerSupabaseClient,
  recentLimit = 5,
): Promise<OrganizationDocumentsOverview> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .select("id, condominium_id, title, indexing_status, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("dashboard.documents_query_failed", {
      errorCode: "DOCUMENTS_QUERY_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const summary = summarizeDocumentStatuses(rows);
  const recent: DashboardDocumentRow[] = rows.slice(0, recentLimit).map((row) => ({
    id: String(row.id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    indexing_status: normalizeIndexingStatus(row.indexing_status),
    created_at: String(row.created_at ?? ""),
  }));

  return { ...summary, recent };
}

import "server-only";

import { AppError } from "@/lib/errors";
import { normalizeIndexingStatus, type IndexingStatus } from "@/lib/indexing/status";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { todayInSaoPaulo } from "@/lib/validation/date-only";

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

export interface AnnouncementStatusSummary {
  total: number;
  approved: number;
  draft: number;
}

export interface TaskStatusSummary {
  total: number;
  pending: number;
  inProgress: number;
  overdue: number;
  done: number;
}

/**
 * Agrega tarefas por status e atraso (função pura, testável).
 * "Atrasada" = prazo anterior a hoje (America/Sao_Paulo) e status diferente de concluída (D-51/V5-10).
 */
export function summarizeTaskStatuses(
  rows: ReadonlyArray<{ status?: unknown; due_date?: unknown }>,
  today: string,
): TaskStatusSummary {
  const summary: TaskStatusSummary = {
    total: 0,
    pending: 0,
    inProgress: 0,
    overdue: 0,
    done: 0,
  };

  for (const row of rows) {
    summary.total += 1;
    const status = row.status;

    if (status === "done") {
      summary.done += 1;
      continue;
    }

    if (status === "in_progress") {
      summary.inProgress += 1;
    } else {
      summary.pending += 1;
    }

    if (typeof row.due_date === "string" && row.due_date.length > 0 && row.due_date < today) {
      summary.overdue += 1;
    }
  }

  return summary;
}

/**
 * Agrega comunicados por status (função pura, testável).
 */
export function summarizeAnnouncementStatuses(
  rows: ReadonlyArray<{ status?: unknown }>,
): AnnouncementStatusSummary {
  const summary: AnnouncementStatusSummary = { total: 0, approved: 0, draft: 0 };

  for (const row of rows) {
    summary.total += 1;

    if (row.status === "approved") {
      summary.approved += 1;
    } else {
      summary.draft += 1;
    }
  }

  return summary;
}

/**
 * Visão real de comunicados visíveis ao usuário (RLS por organização/condomínio).
 * Não cria funções/estruturas no banco.
 */
export async function getOrganizationAnnouncementsOverview(
  supabase: ServerSupabaseClient,
): Promise<AnnouncementStatusSummary> {
  const { data, error } = await supabase.from("announcements").select("id, status");

  if (error) {
    logger.error("dashboard.announcements_query_failed", {
      errorCode: "ANNOUNCEMENTS_QUERY_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return summarizeAnnouncementStatuses((data ?? []) as unknown as Array<{ status?: unknown }>);
}

/**
 * Visão real de tarefas visíveis ao usuário (RLS por organização/condomínio).
 * Não cria funções/estruturas no banco.
 */
export async function getOrganizationTasksOverview(
  supabase: ServerSupabaseClient,
  today: string = todayInSaoPaulo(),
): Promise<TaskStatusSummary> {
  const { data, error } = await supabase.from("tasks").select("id, status, due_date");

  if (error) {
    logger.error("dashboard.tasks_query_failed", {
      errorCode: "TASKS_QUERY_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return summarizeTaskStatuses(
    (data ?? []) as unknown as Array<{ status?: unknown; due_date?: unknown }>,
    today,
  );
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

import "server-only";

import { getAnnouncementAiConfig, type AnnouncementAiConfig } from "@/lib/ai/config";
import { ANNOUNCEMENT_PAGE_SIZE } from "@/lib/announcements/constants";
import { AppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAiProvider, isAiConfigured } from "@/server/ai/provider";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import { parseAnnouncementOutput } from "@/server/announcements/parser";
import {
  buildAnnouncementUserPrompt,
  ANNOUNCEMENT_SYSTEM_PROMPT,
} from "@/server/announcements/prompts";
import type {
  AnnouncementDetailView,
  AnnouncementErrorCode,
  AnnouncementFlags,
  AnnouncementListItem,
  AnnouncementMutationOutcome,
  AnnouncementRow,
  AnnouncementSource,
  AnnouncementStatus,
  AnnouncementUsageSummary,
  AnnouncementVersionRow,
  GenerateAnnouncementOutcome,
} from "@/server/announcements/types";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import type { RetrievedChunk } from "@/server/assistant/types";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const ANNOUNCEMENT_SELECT =
  "id, organization_id, condominium_id, title, subject, body, status, current_version, lock_version, created_by, created_by_name, approved_by, approved_by_name, approved_at, approved_version, created_at, updated_at";

const ANNOUNCEMENT_VERSION_SELECT =
  "id, announcement_id, condominium_id, organization_id, version_number, title, subject, body, status, origin, solicitation, sources, gaps, flags, provider, model, input_tokens, output_tokens, duration_ms, author_id, author_name, updated_by, updated_by_name, created_at, updated_at";

const ANNOUNCEMENT_LIST_SELECT =
  "id, condominium_id, title, subject, status, current_version, lock_version, created_by_name, approved_at, created_at, updated_at";

export const ANNOUNCEMENT_MESSAGES = {
  NOT_CONFIGURED: "O gerador de comunicados por IA não está configurado neste ambiente.",
  PROVIDER_UNAVAILABLE:
    "Não foi possível gerar o comunicado agora. Sua solicitação foi mantida; tente novamente em instantes.",
  CONFLICT:
    "Este comunicado foi alterado após a sua abertura. Recarregue a página e tente novamente.",
  NOT_FOUND: "Comunicado não encontrado.",
  INVALID_STATE: "Esta ação não está disponível para o estado atual do comunicado.",
  SERVICE_UNAVAILABLE: "Não foi possível concluir a operação agora. Tente novamente em instantes.",
  SAVE_SUCCESS: "Rascunho salvo com sucesso.",
  APPROVE_SUCCESS: "Comunicado aprovado com sucesso.",
  DELETE_SUCCESS: "Comunicado excluído com sucesso.",
} as const;

export interface AnnouncementServiceDependencies {
  provider?: AiProvider;
  config?: AnnouncementAiConfig;
  now?: () => number;
}

function normalizeStatus(value: unknown): AnnouncementStatus {
  return value === "approved" ? "approved" : "draft";
}

function normalizeSources(value: unknown): AnnouncementSource[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      index: typeof item.index === "number" ? item.index : 0,
      document_id: typeof item.document_id === "string" ? item.document_id : "",
      document_title: typeof item.document_title === "string" ? item.document_title : "",
      page_number: typeof item.page_number === "number" ? item.page_number : null,
      chunk_index: typeof item.chunk_index === "number" ? item.chunk_index : 0,
      excerpt: typeof item.excerpt === "string" ? item.excerpt : "",
    }))
    .filter((item) => item.document_id.length > 0);
}

function normalizeGaps(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function normalizeFlags(value: unknown): AnnouncementFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const record = value as Record<string, unknown>;
  const topics = Array.isArray(record.sensitive_topics)
    ? record.sensitive_topics.filter((topic): topic is string => typeof topic === "string")
    : [];

  return topics.length > 0 ? { sensitive_topics: topics } : {};
}

function mapVersionRow(row: Record<string, unknown>): AnnouncementVersionRow {
  return {
    id: String(row.id ?? ""),
    announcement_id: String(row.announcement_id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    organization_id: String(row.organization_id ?? ""),
    version_number: Number(row.version_number ?? 0),
    title: String(row.title ?? ""),
    subject: String(row.subject ?? ""),
    body: String(row.body ?? ""),
    status: normalizeStatus(row.status),
    origin: row.origin === "manual_edit" ? "manual_edit" : "ai_generation",
    solicitation: typeof row.solicitation === "string" ? row.solicitation : null,
    sources: normalizeSources(row.sources),
    gaps: normalizeGaps(row.gaps),
    flags: normalizeFlags(row.flags),
    provider: typeof row.provider === "string" ? row.provider : null,
    model: typeof row.model === "string" ? row.model : null,
    input_tokens: typeof row.input_tokens === "number" ? row.input_tokens : null,
    output_tokens: typeof row.output_tokens === "number" ? row.output_tokens : null,
    duration_ms: typeof row.duration_ms === "number" ? row.duration_ms : null,
    author_id: typeof row.author_id === "string" ? row.author_id : null,
    author_name: String(row.author_name ?? ""),
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
    updated_by_name: typeof row.updated_by_name === "string" ? row.updated_by_name : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapAnnouncementRow(row: Record<string, unknown>): AnnouncementRow {
  return {
    id: String(row.id ?? ""),
    organization_id: String(row.organization_id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    subject: String(row.subject ?? ""),
    body: String(row.body ?? ""),
    status: normalizeStatus(row.status),
    current_version: Number(row.current_version ?? 1),
    lock_version: Number(row.lock_version ?? 1),
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_by_name: String(row.created_by_name ?? ""),
    approved_by: typeof row.approved_by === "string" ? row.approved_by : null,
    approved_by_name: typeof row.approved_by_name === "string" ? row.approved_by_name : null,
    approved_at: typeof row.approved_at === "string" ? row.approved_at : null,
    approved_version: typeof row.approved_version === "number" ? row.approved_version : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapListItem(row: Record<string, unknown>): AnnouncementListItem {
  return {
    id: String(row.id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    subject: String(row.subject ?? ""),
    status: normalizeStatus(row.status),
    current_version: Number(row.current_version ?? 1),
    lock_version: Number(row.lock_version ?? 1),
    created_by_name: String(row.created_by_name ?? ""),
    approved_at: typeof row.approved_at === "string" ? row.approved_at : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export interface ListAnnouncementsOptions {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: "all" | "draft" | "approved";
  subject?: string;
}

export async function listAnnouncements(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  options: ListAnnouncementsOptions = {},
): Promise<{ items: AnnouncementListItem[]; total: number; page: number; pageSize: number }> {
  const page =
    Number.isFinite(options.page) && (options.page ?? 0) >= 1 ? Math.floor(options.page ?? 1) : 1;
  const pageSize = Math.min(
    Math.max(Math.floor(options.pageSize ?? ANNOUNCEMENT_PAGE_SIZE) || ANNOUNCEMENT_PAGE_SIZE, 1),
    50,
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("announcements")
    .select(ANNOUNCEMENT_LIST_SELECT, { count: "exact" })
    .eq("condominium_id", condominiumId);

  if (options.status && options.status !== "all") {
    query = query.eq("status", options.status);
  }

  if (options.subject && options.subject.trim().length > 0) {
    query = query.ilike("subject", `%${escapeIlike(options.subject.trim())}%`);
  }

  const search = options.q?.trim();
  if (search) {
    query = query.ilike("title", `%${escapeIlike(search)}%`);
  }

  const { data, error, count } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    logger.error("announcements.list_failed", {
      errorCode: "ANNOUNCEMENTS_LIST_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  const items = ((data ?? []) as unknown as Array<Record<string, unknown>>).map(mapListItem);
  return { items, total: count ?? items.length, page, pageSize };
}

export async function getAnnouncementDetail(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  announcementId: string,
): Promise<AnnouncementDetailView | null> {
  const { data: announcementData, error: announcementError } = await supabase
    .from("announcements")
    .select(ANNOUNCEMENT_SELECT)
    .eq("id", announcementId)
    .eq("condominium_id", condominiumId)
    .maybeSingle();

  if (announcementError) {
    logger.error("announcements.detail_query_failed", {
      errorCode: "ANNOUNCEMENT_DETAIL_FAILED",
      ...describeError(announcementError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: announcementError });
  }

  if (!announcementData) {
    return null;
  }

  const announcement = mapAnnouncementRow(announcementData as unknown as Record<string, unknown>);

  const { data: versionsData, error: versionsError } = await supabase
    .from("announcement_versions")
    .select(ANNOUNCEMENT_VERSION_SELECT)
    .eq("announcement_id", announcementId)
    .eq("condominium_id", condominiumId)
    .order("version_number", { ascending: false });

  if (versionsError) {
    logger.error("announcements.versions_query_failed", {
      errorCode: "ANNOUNCEMENT_VERSIONS_FAILED",
      ...describeError(versionsError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: versionsError });
  }

  const versions = ((versionsData ?? []) as unknown as Array<Record<string, unknown>>).map(
    mapVersionRow,
  );
  const currentVersion =
    versions.find((version) => version.version_number === announcement.current_version) ??
    versions[0];

  if (!currentVersion) {
    return null;
  }

  return { announcement, currentVersion, versions };
}

export async function getAnnouncementUsageSummary(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  limits: { userHourlyLimit: number; orgMonthlyLimit: number },
): Promise<AnnouncementUsageSummary | null> {
  try {
    const { data, error } = await supabase.rpc("get_announcement_usage_summary", {
      p_condominium_id: condominiumId,
      p_user_hour_limit: limits.userHourlyLimit,
      p_org_month_limit: limits.orgMonthlyLimit,
    });

    if (error || !data || typeof data !== "object") {
      return null;
    }

    const record = data as Record<string, unknown>;
    return {
      userUsedHour: Number(record.user_used_hour ?? 0),
      userLimitHour: Number(record.user_limit_hour ?? limits.userHourlyLimit),
      orgUsedMonth: Number(record.org_used_month ?? 0),
      orgLimitMonth: Number(record.org_limit_month ?? limits.orgMonthlyLimit),
    };
  } catch {
    return null;
  }
}

async function logEmbeddingUsage(params: {
  supabase: ServerSupabaseClient;
  condominiumId: string;
  provider: string;
  model: string;
  status: "success" | "error" | "timeout";
  errorCode?: string | null;
  inputTokens?: number | null;
  durationMs: number;
}): Promise<void> {
  try {
    const { error } = await params.supabase.rpc("log_ai_usage_call", {
      p_condominium_id: params.condominiumId,
      p_conversation_id: null,
      p_kind: "embedding",
      p_provider: params.provider,
      p_model: params.model,
      p_status: params.status,
      p_error_code: params.errorCode ?? null,
      p_input_tokens:
        typeof params.inputTokens === "number" && params.inputTokens >= 0
          ? params.inputTokens
          : null,
      p_output_tokens: null,
      p_duration_ms: params.durationMs >= 0 ? params.durationMs : null,
    });

    if (error) {
      logger.warn("announcements.embedding_usage_log_failed", {
        errorCode: "AI_USAGE_LOG_FAILED",
      });
    }
  } catch {
    logger.warn("announcements.embedding_usage_log_failed", {
      errorCode: "AI_USAGE_LOG_FAILED",
    });
  }
}

async function finalizeGenerationUsage(params: {
  supabase: ServerSupabaseClient;
  usageId: string;
  status: "success" | "error" | "timeout";
  errorCode?: string | null;
  provider?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationMs?: number | null;
}): Promise<void> {
  try {
    await params.supabase.rpc("finalize_announcement_generation", {
      p_usage_id: params.usageId,
      p_status: params.status,
      p_error_code: params.errorCode ?? null,
      p_provider: params.provider ?? null,
      p_model: params.model ?? null,
      p_input_tokens:
        typeof params.inputTokens === "number" && params.inputTokens >= 0
          ? params.inputTokens
          : null,
      p_output_tokens:
        typeof params.outputTokens === "number" && params.outputTokens >= 0
          ? params.outputTokens
          : null,
      p_duration_ms:
        typeof params.durationMs === "number" && params.durationMs >= 0 ? params.durationMs : null,
    });
  } catch (error) {
    logger.warn("announcements.finalize_usage_failed", describeError(error));
  }
}

async function hasIndexedDocuments(
  supabase: ServerSupabaseClient,
  condominiumId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .select("id")
    .eq("condominium_id", condominiumId)
    .eq("indexing_status", "indexed")
    .limit(1);

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return Array.isArray(data) && data.length > 0;
}

export async function hasIndexedDocumentsForCondominium(
  supabase: ServerSupabaseClient,
  condominiumId: string,
): Promise<boolean> {
  try {
    return await hasIndexedDocuments(supabase, condominiumId);
  } catch {
    return false;
  }
}

function mapRetrievedChunks(rows: unknown): RetrievedChunk[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .map((row) => ({
      chunkId: String(row.chunk_id ?? ""),
      documentId: String(row.document_id ?? ""),
      documentTitle: String(row.document_title ?? ""),
      content: String(row.content ?? ""),
      pageNumber: typeof row.page_number === "number" ? row.page_number : null,
      chunkIndex: typeof row.chunk_index === "number" ? row.chunk_index : 0,
      similarity: typeof row.similarity === "number" ? row.similarity : 0,
    }))
    .filter((chunk) => chunk.documentId.length > 0);
}

function providerErrorCode(error: unknown): string {
  if (error instanceof AiProviderError) {
    return error.code;
  }

  return "provider_error";
}

function providerFailureStatus(error: unknown): "error" | "timeout" {
  return error instanceof AiProviderError && error.kind === "timeout" ? "timeout" : "error";
}

export interface GenerateAnnouncementParams {
  supabase: ServerSupabaseClient;
  condominiumId: string;
  condominiumName: string;
  userId: string;
  organizationId: string;
  announcementId?: string | null;
  expectedLockVersion?: number | null;
  solicitation: string;
  dependencies?: AnnouncementServiceDependencies;
}

/**
 * Fluxo completo de geração (D-26/D-28/D-34/D-36/D-37/D-38; plano §3.2 e §5):
 * limite → RAG opcional → prompt/guardrails → OpenAI → parser/citações/lacunas
 * → persistência atômica (rascunho/versão) → consumo/auditoria sem conteúdo.
 */
export async function generateAnnouncement(
  params: GenerateAnnouncementParams,
): Promise<GenerateAnnouncementOutcome> {
  const config = params.dependencies?.config ?? getAnnouncementAiConfig();
  const now = params.dependencies?.now ?? (() => Date.now());
  const provider = params.dependencies?.provider ?? (isAiConfigured() ? getAiProvider() : null);

  if (!provider) {
    return {
      ok: false,
      code: "AI_NOT_CONFIGURED",
      message: ANNOUNCEMENT_MESSAGES.NOT_CONFIGURED,
    };
  }

  const solicitation = params.solicitation.trim();

  // 1. Reserva de limite (antes do provedor; sem conteúdo)
  let reservation: Record<string, unknown>;
  try {
    const { data, error } = await params.supabase.rpc("reserve_announcement_generation", {
      p_condominium_id: params.condominiumId,
      p_user_hour_limit: config.userHourlyLimit,
      p_org_month_limit: config.orgMonthlyLimit,
    });

    if (error || !data || typeof data !== "object") {
      logger.error("announcements.reserve_failed", {
        errorCode: "ANNOUNCEMENT_RESERVE_FAILED",
        ...describeError(error),
      });
      return {
        ok: false,
        code: "SERVICE_UNAVAILABLE",
        message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
      };
    }

    reservation = data as Record<string, unknown>;
  } catch (error) {
    logger.error("announcements.reserve_exception", {
      errorCode: "ANNOUNCEMENT_RESERVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  if (reservation.allowed !== true) {
    const scope = reservation.scope === "org_month" ? "org_month" : "user_hour";
    const limit = Number(reservation.limit ?? 0);
    const used = Number(reservation.used ?? 0);
    const retryAfter = Number(reservation.retry_after_seconds ?? 0);

    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
      resourceType: "announcement",
      resourceId: params.announcementId ?? null,
      metadata: {
        feature: "announcement",
        scope,
        limit,
        used,
      },
    });

    const message =
      scope === "org_month"
        ? `Limite de gerações da organização atingido neste mês (${used}/${limit}). Tente novamente no próximo mês.`
        : `Limite de gerações atingido nesta hora (${used}/${limit}).${
            retryAfter > 0
              ? ` Tente novamente em cerca de ${Math.ceil(retryAfter / 60)} minuto(s).`
              : " Tente novamente mais tarde."
          }`;

    return { ok: false, code: "AI_USAGE_LIMIT_EXCEEDED", message };
  }

  const usageId = typeof reservation.usage_id === "string" ? reservation.usage_id : null;

  if (!usageId) {
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  const startedAt = now();

  // 2. RAG opcional sobre documentos indexados do condomínio
  let chunks: RetrievedChunk[] = [];

  try {
    const indexed = await hasIndexedDocuments(params.supabase, params.condominiumId);

    if (indexed) {
      const embedStartedAt = now();
      let embeddingResult: Awaited<ReturnType<AiProvider["embedTexts"]>>;

      try {
        embeddingResult = await provider.embedTexts([solicitation]);
      } catch (error) {
        const code = providerErrorCode(error);
        const status = providerFailureStatus(error);

        await logEmbeddingUsage({
          supabase: params.supabase,
          condominiumId: params.condominiumId,
          provider: provider.name,
          model: config.embeddingModel,
          status,
          errorCode: code,
          durationMs: now() - embedStartedAt,
        });
        await finalizeGenerationUsage({
          supabase: params.supabase,
          usageId,
          status,
          errorCode: code,
          provider: provider.name,
          model: config.embeddingModel,
          durationMs: now() - startedAt,
        });
        await writeAuditLog({
          actorUserId: params.userId,
          organizationId: params.organizationId,
          action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
          resourceType: "announcement",
          resourceId: params.announcementId ?? null,
          metadata: {
            feature: "announcement",
            stage: "embedding",
            error_code: code,
          },
        });
        return {
          ok: false,
          code: "AI_PROVIDER_UNAVAILABLE",
          message: ANNOUNCEMENT_MESSAGES.PROVIDER_UNAVAILABLE,
        };
      }

      await logEmbeddingUsage({
        supabase: params.supabase,
        condominiumId: params.condominiumId,
        provider: provider.name,
        model: embeddingResult.model,
        status: "success",
        inputTokens: embeddingResult.usage?.inputTokens ?? null,
        durationMs: now() - embedStartedAt,
      });

      const embedding = embeddingResult.embeddings[0];

      if (!embedding) {
        throw new AppError("AI_PROVIDER_UNAVAILABLE");
      }

      const { data: matchData, error: matchError } = await params.supabase.rpc(
        "match_document_chunks",
        {
          p_condominium_id: params.condominiumId,
          p_query_embedding: JSON.stringify(embedding),
          p_match_count: config.retrievalTopK,
          p_min_similarity: config.minSimilarity,
        },
      );

      if (matchError) {
        throw new AppError("SERVICE_UNAVAILABLE", { cause: matchError });
      }

      chunks = mapRetrievedChunks(matchData);
    }
  } catch (error) {
    const code = error instanceof AppError ? error.code : "SERVICE_UNAVAILABLE";
    logger.error("announcements.rag_failed", {
      errorCode: "ANNOUNCEMENT_RAG_FAILED",
      ...describeError(error),
    });
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "rag_failed",
      provider: provider.name,
      model: config.embeddingModel,
      durationMs: now() - startedAt,
    });
    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "announcement",
      resourceId: params.announcementId ?? null,
      metadata: {
        feature: "announcement",
        stage: "rag",
        error_code: code === "AI_PROVIDER_UNAVAILABLE" ? "rag_provider_error" : "rag_failed",
      },
    });
    return {
      ok: false,
      code: "AI_PROVIDER_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  // 3. Chamada de chat (sem fallback; timeout/retry do provedor)
  const prompt = buildAnnouncementUserPrompt({
    condominiumName: params.condominiumName,
    solicitation,
    chunks,
  });

  let chatResult: Awaited<ReturnType<AiProvider["generateAnswer"]>>;

  try {
    chatResult = await provider.generateAnswer({
      system: ANNOUNCEMENT_SYSTEM_PROMPT,
      history: [],
      question: prompt,
      maxOutputTokens: config.maxOutputTokens,
      temperature: 0.2,
    });
  } catch (error) {
    const code = providerErrorCode(error);
    const status = providerFailureStatus(error);
    const isNotConfigured = error instanceof AiProviderError && error.kind === "not_configured";

    logger.warn("announcements.provider_failed", {
      errorCode: code,
      condominiumId: params.condominiumId,
      action: "announcement_generation_chat",
    });
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status,
      errorCode: code,
      provider: provider.name,
      model: config.chatModel,
      durationMs: now() - startedAt,
    });
    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "announcement",
      resourceId: params.announcementId ?? null,
      metadata: {
        feature: "announcement",
        stage: "chat",
        error_code: code,
      },
    });
    return {
      ok: false,
      code: isNotConfigured ? "AI_NOT_CONFIGURED" : "AI_PROVIDER_UNAVAILABLE",
      message: isNotConfigured
        ? ANNOUNCEMENT_MESSAGES.NOT_CONFIGURED
        : ANNOUNCEMENT_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  // 4. Parser/validação/citações/lacunas/flags
  const parsed = parseAnnouncementOutput(chatResult.content, chunks, { solicitation });

  if (!parsed.ok) {
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "invalid_response",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs: now() - startedAt,
    });
    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "announcement",
      resourceId: params.announcementId ?? null,
      metadata: {
        feature: "announcement",
        stage: "parse",
        error_code: parsed.errorCode,
      },
    });
    return {
      ok: false,
      code: "AI_PROVIDER_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  const data = parsed.data;
  const durationMs = now() - startedAt;

  // 5. Persistência atômica via RPC (rascunho inicial ou nova versão)
  try {
    if (params.announcementId) {
      const { data: rpcData, error: rpcError } = await params.supabase.rpc(
        "create_announcement_version",
        {
          p_announcement_id: params.announcementId,
          p_condominium_id: params.condominiumId,
          p_expected_lock_version: params.expectedLockVersion ?? 0,
          p_title: data.title,
          p_subject: data.subject,
          p_body: data.body,
          p_solicitation: solicitation,
          p_sources: data.sources,
          p_gaps: data.gaps,
          p_flags: data.flags,
          p_provider: provider.name,
          p_model: chatResult.model,
          p_input_tokens: chatResult.usage?.inputTokens ?? null,
          p_output_tokens: chatResult.usage?.outputTokens ?? null,
          p_duration_ms: durationMs,
        },
      );

      if (rpcError) {
        throw rpcError;
      }

      const result = (rpcData ?? {}) as Record<string, unknown>;

      if (result.ok !== true) {
        // O provedor concluiu a geração; o conflito impede persistir a nova versão.
        await finalizeGenerationUsage({
          supabase: params.supabase,
          usageId,
          status: "success",
          provider: provider.name,
          model: chatResult.model,
          inputTokens: chatResult.usage?.inputTokens ?? null,
          outputTokens: chatResult.usage?.outputTokens ?? null,
          durationMs,
        });
        return {
          ok: false,
          code: "CONFLICT",
          message: ANNOUNCEMENT_MESSAGES.CONFLICT,
          currentLockVersion:
            typeof result.current_lock_version === "number"
              ? result.current_lock_version
              : undefined,
        };
      }

      await finalizeGenerationUsage({
        supabase: params.supabase,
        usageId,
        status: "success",
        provider: provider.name,
        model: chatResult.model,
        inputTokens: chatResult.usage?.inputTokens ?? null,
        outputTokens: chatResult.usage?.outputTokens ?? null,
        durationMs,
      });

      return {
        ok: true,
        announcementId:
          typeof result.announcement_id === "string"
            ? result.announcement_id
            : params.announcementId,
        versionNumber: Number(result.version_number ?? 0),
        lockVersion: Number(result.lock_version ?? 0),
      };
    }

    const { data: rpcData, error: rpcError } = await params.supabase.rpc(
      "create_announcement_draft",
      {
        p_condominium_id: params.condominiumId,
        p_title: data.title,
        p_subject: data.subject,
        p_body: data.body,
        p_solicitation: solicitation,
        p_sources: data.sources,
        p_gaps: data.gaps,
        p_flags: data.flags,
        p_provider: provider.name,
        p_model: chatResult.model,
        p_input_tokens: chatResult.usage?.inputTokens ?? null,
        p_output_tokens: chatResult.usage?.outputTokens ?? null,
        p_duration_ms: durationMs,
      },
    );

    if (rpcError) {
      throw rpcError;
    }

    const result = (rpcData ?? {}) as Record<string, unknown>;

    if (result.ok !== true || typeof result.announcement_id !== "string") {
      throw new Error("announcement_persist_failed");
    }

    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "success",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs,
    });

    return {
      ok: true,
      announcementId: result.announcement_id,
      versionNumber: Number(result.version_number ?? 1),
      lockVersion: Number(result.lock_version ?? 1),
    };
  } catch (error) {
    logger.error("announcements.persist_failed", {
      errorCode: "ANNOUNCEMENT_PERSIST_FAILED",
      ...describeError(error),
    });
    await finalizeGenerationUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "persistence_failed",
      provider: provider.name,
      model: chatResult.model,
      inputTokens: chatResult.usage?.inputTokens ?? null,
      outputTokens: chatResult.usage?.outputTokens ?? null,
      durationMs,
    });
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

function mapRpcFailure(
  error: unknown,
  fallbackMessage: string,
): { code: AnnouncementErrorCode; message: string } {
  const record = (error ?? {}) as { code?: string; message?: string };
  const message = (record.message ?? "").toLowerCase();

  if (record.code === "42501" || message.includes("forbidden")) {
    return { code: "NOT_FOUND", message: ANNOUNCEMENT_MESSAGES.NOT_FOUND };
  }

  if (record.code === "P0002" || message.includes("not_found")) {
    return { code: "NOT_FOUND", message: ANNOUNCEMENT_MESSAGES.NOT_FOUND };
  }

  if (record.code === "22023" || message.includes("invalid_state")) {
    return { code: "INVALID_STATE", message: ANNOUNCEMENT_MESSAGES.INVALID_STATE };
  }

  if (message.includes("invalid_")) {
    return { code: "VALIDATION_ERROR", message: fallbackMessage };
  }

  return { code: "SERVICE_UNAVAILABLE", message: fallbackMessage };
}

function parseMutationResult(data: unknown, successMessage: string): AnnouncementMutationOutcome {
  const result = (data ?? {}) as Record<string, unknown>;

  if (result.ok === false && result.reason === "conflict") {
    return {
      ok: false,
      code: "CONFLICT",
      message: ANNOUNCEMENT_MESSAGES.CONFLICT,
      currentLockVersion:
        typeof result.current_lock_version === "number" ? result.current_lock_version : undefined,
    };
  }

  if (result.ok !== true) {
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  return {
    ok: true,
    message: successMessage,
    lockVersion: typeof result.lock_version === "number" ? result.lock_version : undefined,
    versionNumber: typeof result.version_number === "number" ? result.version_number : undefined,
  };
}

export async function updateAnnouncementDraft(
  supabase: ServerSupabaseClient,
  input: {
    announcementId: string;
    condominiumId: string;
    expectedLockVersion: number;
    title: string;
    subject: string;
    body: string;
  },
): Promise<AnnouncementMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("update_announcement_draft", {
      p_announcement_id: input.announcementId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
      p_title: input.title,
      p_subject: input.subject,
      p_body: input.body,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, ANNOUNCEMENT_MESSAGES.SAVE_SUCCESS);
  } catch (error) {
    logger.error("announcements.update_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function startAnnouncementRevision(
  supabase: ServerSupabaseClient,
  input: { announcementId: string; condominiumId: string; expectedLockVersion: number },
): Promise<AnnouncementMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("start_announcement_revision", {
      p_announcement_id: input.announcementId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, "Nova versão em rascunho criada para edição.");
  } catch (error) {
    logger.error("announcements.revision_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function approveAnnouncementRecord(
  supabase: ServerSupabaseClient,
  input: { announcementId: string; condominiumId: string; expectedLockVersion: number },
): Promise<AnnouncementMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("approve_announcement", {
      p_announcement_id: input.announcementId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, ANNOUNCEMENT_MESSAGES.APPROVE_SUCCESS);
  } catch (error) {
    logger.error("announcements.approve_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function deleteAnnouncementRecord(
  supabase: ServerSupabaseClient,
  input: { announcementId: string; condominiumId: string },
): Promise<AnnouncementMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("delete_announcement", {
      p_announcement_id: input.announcementId,
      p_condominium_id: input.condominiumId,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    if (data !== true) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: ANNOUNCEMENT_MESSAGES.NOT_FOUND,
      };
    }

    return { ok: true, message: ANNOUNCEMENT_MESSAGES.DELETE_SUCCESS };
  } catch (error) {
    logger.error("announcements.delete_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: ANNOUNCEMENT_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

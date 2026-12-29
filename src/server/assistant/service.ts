import "server-only";

import * as Sentry from "@sentry/nextjs";

import {
  AI_HISTORY_CHAR_LIMIT,
  AI_HISTORY_MESSAGE_LIMIT,
  getAiConfig,
  type AiConfig,
} from "@/lib/ai/config";
import { AppError, mapDatabaseError } from "@/lib/errors";
import { normalizeIndexingStatus } from "@/lib/indexing/status";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAiProvider, isAiConfigured } from "@/server/ai/provider";
import { AiProviderError, type AiProvider, type AiChatTurn } from "@/server/ai/provider/types";
import {
  ABSTENTION_MESSAGE,
  ABSTENTION_REASON_INSUFFICIENT_EVIDENCE,
  mapAnswerCitations,
} from "@/server/assistant/answer";
import {
  ASSISTANT_SYSTEM_PROMPT,
  buildHistoryForModel,
  buildQuestionPrompt,
} from "@/server/assistant/prompts";
import type {
  AiUsageSummary,
  AssistantCitation,
  AssistantMessageView,
  CondominiumIndexingSummary,
  ConversationRow,
  MessageRow,
  RetrievedChunk,
} from "@/server/assistant/types";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type AssistantSupabaseClient = ServerSupabaseClient;

const CONVERSATION_SELECT = "id, condominium_id, user_id, title, created_at, updated_at";
const MESSAGE_SELECT =
  "id, conversation_id, role, content, citations, model, input_tokens, output_tokens, created_at";

export interface AskAssistantQuestionInput {
  supabase: ServerSupabaseClient;
  userId: string;
  organizationId: string;
  condominiumId: string;
  conversationId?: string;
  question: string;
}

export interface AssistantServiceDependencies {
  config?: AiConfig;
  provider?: AiProvider;
  isAiConfigured?: () => boolean;
  now?: () => number;
}

export interface AskAssistantQuestionOutput {
  conversationId: string;
  questionMessage: AssistantMessageView;
  answerMessage: AssistantMessageView;
}

interface ReservationResult {
  allowed: boolean;
  scope?: "user_hour" | "org_month";
  limit?: number;
  used?: number;
  retryAfterSeconds?: number | null;
}

function captureAssistantException(error: unknown, errorCode: string, operation: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "assistant", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

function mapAssistantError(error: unknown, event: string): AppError {
  const mapped = mapDatabaseError(error as { code?: string; message?: string });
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

function parseJsonObject(data: unknown): Record<string, unknown> | null {
  let value = data;

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function toNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseUsageSummary(data: unknown): AiUsageSummary | null {
  const record = parseJsonObject(data);

  if (!record) {
    return null;
  }

  const userUsedHour = toNumberOrNull(record.user_used_hour);
  const userLimitHour = toNumberOrNull(record.user_limit_hour);
  const orgUsedMonth = toNumberOrNull(record.org_used_month);
  const orgLimitMonth = toNumberOrNull(record.org_limit_month);

  if (
    userUsedHour === null ||
    userLimitHour === null ||
    orgUsedMonth === null ||
    orgLimitMonth === null
  ) {
    return null;
  }

  return { userUsedHour, userLimitHour, orgUsedMonth, orgLimitMonth };
}

function parseReservation(data: unknown): ReservationResult | null {
  const record = parseJsonObject(data);

  if (!record || typeof record.allowed !== "boolean") {
    return null;
  }

  if (!record.allowed) {
    const scope = record.scope === "org_month" ? "org_month" : "user_hour";
    return {
      allowed: false,
      scope,
      limit: toNumberOrNull(record.limit) ?? undefined,
      used: toNumberOrNull(record.used) ?? undefined,
      retryAfterSeconds: toNumberOrNull(record.retry_after_seconds),
    };
  }

  return { allowed: true };
}

function parseRetrievedChunks(data: unknown): RetrievedChunk[] {
  let value = data;

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(value)) {
    return [];
  }

  const chunks: RetrievedChunk[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const record = item as Record<string, unknown>;

    if (
      typeof record.document_id !== "string" ||
      typeof record.document_title !== "string" ||
      typeof record.content !== "string"
    ) {
      continue;
    }

    chunks.push({
      chunkId: typeof record.chunk_id === "string" ? record.chunk_id : "",
      documentId: record.document_id,
      documentTitle: record.document_title,
      content: record.content,
      pageNumber: toNumberOrNull(record.page_number),
      chunkIndex: toNumberOrNull(record.chunk_index) ?? 0,
      similarity: toNumberOrNull(record.similarity) ?? 0,
    });
  }

  return chunks;
}

export function parseStoredCitations(value: unknown): AssistantCitation[] {
  let parsed = value;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const citations: AssistantCitation[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const record = item as Record<string, unknown>;

    if (
      typeof record.index !== "number" ||
      typeof record.document_id !== "string" ||
      typeof record.document_title !== "string" ||
      typeof record.excerpt !== "string"
    ) {
      continue;
    }

    citations.push({
      index: record.index,
      document_id: record.document_id,
      document_title: record.document_title,
      page_number: toNumberOrNull(record.page_number),
      chunk_index: toNumberOrNull(record.chunk_index) ?? 0,
      excerpt: record.excerpt,
    });
  }

  return citations.sort((left, right) => left.index - right.index);
}

export function toMessageView(row: MessageRow): AssistantMessageView {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    citations: parseStoredCitations(row.citations),
    model: row.model,
    createdAt: row.created_at,
  };
}

function mapProviderError(error: unknown): {
  usageStatus: "error" | "timeout";
  usageErrorCode: string;
} {
  if (error instanceof AiProviderError) {
    if (error.kind === "timeout") {
      return { usageStatus: "timeout", usageErrorCode: "provider_timeout" };
    }
    return { usageStatus: "error", usageErrorCode: error.code };
  }

  return { usageStatus: "error", usageErrorCode: "provider_error" };
}

function buildLimitMessage(reservation: ReservationResult): string {
  if (reservation.scope === "org_month") {
    return `Sua organização atingiu o limite de ${reservation.limit ?? 300} perguntas neste mês.`;
  }

  const base = `Você atingiu o limite de ${reservation.limit ?? 20} perguntas nesta hora.`;

  if (reservation.retryAfterSeconds && reservation.retryAfterSeconds > 0) {
    const minutes = Math.max(1, Math.ceil(reservation.retryAfterSeconds / 60));
    return `${base} Tente novamente em ${minutes} ${minutes > 1 ? "minutos" : "minuto"}.`;
  }

  return `${base} Tente novamente mais tarde.`;
}

export async function listConversationsForUser(
  supabase: ServerSupabaseClient,
  condominiumId: string,
): Promise<ConversationRow[]> {
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_SELECT)
    .eq("condominium_id", condominiumId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    throw mapAssistantError(error, "assistant.conversations_query_failed");
  }

  return (data ?? []) as unknown as ConversationRow[];
}

export async function getConversationForUser(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  conversationId: string,
): Promise<ConversationRow | null> {
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_SELECT)
    .eq("id", conversationId)
    .eq("condominium_id", condominiumId)
    .maybeSingle();

  if (error) {
    throw mapAssistantError(error, "assistant.conversation_load_failed");
  }

  return (data as unknown as ConversationRow | null) ?? null;
}

export async function listMessagesForConversation(
  supabase: ServerSupabaseClient,
  conversationId: string,
): Promise<MessageRow[]> {
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_SELECT)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throw mapAssistantError(error, "assistant.messages_query_failed");
  }

  return (data ?? []) as unknown as MessageRow[];
}

export async function deleteConversationRecord(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  conversationId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("conversations")
    .delete()
    .eq("id", conversationId)
    .eq("condominium_id", condominiumId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapAssistantError(error, "assistant.conversation_delete_failed");
  }

  return Boolean(data);
}

export async function hasIndexedDocumentsForCondominium(
  supabase: ServerSupabaseClient,
  condominiumId: string,
): Promise<boolean> {
  const { count, error } = await supabase
    .from("condominium_documents")
    .select("id", { count: "exact", head: true })
    .eq("condominium_id", condominiumId)
    .eq("indexing_status", "indexed");

  if (error) {
    throw mapAssistantError(error, "assistant.indexed_documents_query_failed");
  }

  return typeof count === "number" && count > 0;
}

/**
 * Resumo dos estados de indexação do condomínio para orientar a tela do
 * assistente (em indexação, falha, somente não indexados ou sem documentos).
 */
export async function getCondominiumIndexingSummary(
  supabase: ServerSupabaseClient,
  condominiumId: string,
): Promise<CondominiumIndexingSummary> {
  const { data, error } = await supabase
    .from("condominium_documents")
    .select("indexing_status")
    .eq("condominium_id", condominiumId);

  if (error) {
    throw mapAssistantError(error, "assistant.indexing_summary_query_failed");
  }

  const summary: CondominiumIndexingSummary = {
    indexed: 0,
    pending: 0,
    indexing: 0,
    failed: 0,
    notIndexed: 0,
    total: 0,
  };
  const rows = (data ?? []) as unknown as Array<{ indexing_status?: unknown }>;

  for (const row of rows) {
    const status = normalizeIndexingStatus(row.indexing_status);

    if (status === "indexed") {
      summary.indexed += 1;
    } else if (status === "pending") {
      summary.pending += 1;
    } else if (status === "indexing") {
      summary.indexing += 1;
    } else if (status === "failed") {
      summary.failed += 1;
    } else {
      summary.notIndexed += 1;
    }

    summary.total += 1;
  }

  return summary;
}

export async function getAiUsageSummary(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  limits: { userLimitHour: number; orgLimitMonth: number },
): Promise<AiUsageSummary | null> {
  try {
    const { data, error } = await supabase.rpc("get_ai_usage_summary", {
      p_condominium_id: condominiumId,
      p_user_hour_limit: limits.userLimitHour,
      p_org_month_limit: limits.orgLimitMonth,
    });

    if (error) {
      return null;
    }

    return parseUsageSummary(data);
  } catch {
    return null;
  }
}

async function logAiUsageCall(params: {
  supabase: ServerSupabaseClient;
  condominiumId: string;
  conversationId: string | null;
  providerName: string;
  kind: "embedding" | "chat";
  model: string | null;
  status: "success" | "error" | "timeout";
  errorCode?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationMs: number;
}): Promise<void> {
  try {
    const { error } = await params.supabase.rpc("log_ai_usage_call", {
      p_condominium_id: params.condominiumId,
      p_conversation_id: params.conversationId,
      p_kind: params.kind,
      p_provider: params.providerName,
      p_model: params.model ?? "",
      p_status: params.status,
      p_error_code: params.errorCode ?? null,
      p_input_tokens: params.inputTokens ?? null,
      p_output_tokens: params.outputTokens ?? null,
      p_duration_ms: params.durationMs,
    });

    if (error) {
      logger.warn("ai_usage.log_failed", {
        action: "log_ai_usage",
        errorCode: "AI_USAGE_LOG_FAILED",
      });
    }
  } catch {
    logger.warn("ai_usage.log_failed", {
      action: "log_ai_usage",
      errorCode: "AI_USAGE_LOG_FAILED",
    });
  }
}

/**
 * Fluxo completo da pergunta (RF-03/04/06/09; D-18/D-20/D-22/D-23):
 * limites → embedding → busca vetorial filtrada → abstenção ou chat com
 * guardrails → citações mapeadas no servidor → persistência → auditoria.
 */
export async function askAssistantQuestion(
  input: AskAssistantQuestionInput,
  dependencies: AssistantServiceDependencies = {},
): Promise<AskAssistantQuestionOutput> {
  const startedAt = Date.now();
  const now = dependencies.now ?? (() => Date.now());
  const config = dependencies.config ?? getAiConfig();
  const configured = dependencies.isAiConfigured ? dependencies.isAiConfigured() : isAiConfigured();
  const { supabase, userId, organizationId, condominiumId, question } = input;

  if (!configured) {
    throw new AppError("AI_NOT_CONFIGURED");
  }

  let conversation: ConversationRow | null = null;

  if (input.conversationId) {
    conversation = await getConversationForUser(supabase, condominiumId, input.conversationId);

    if (!conversation) {
      throw new AppError("CONVERSATION_NOT_FOUND");
    }
  }

  // ER-02: sem documentos indexados não há chamada ao provedor
  const hasIndexed = await hasIndexedDocumentsForCondominium(supabase, condominiumId);

  if (!hasIndexed) {
    throw new AppError("AI_NO_INDEXED_DOCUMENTS");
  }

  // Limites D-20 (reserva atômica em ai_usage via RPC)
  let reservationData: unknown;

  try {
    const { data, error } = await supabase.rpc("reserve_ai_question", {
      p_condominium_id: condominiumId,
      p_user_hour_limit: config.userHourlyLimit,
      p_org_month_limit: config.orgMonthlyLimit,
    });

    if (error) {
      throw error;
    }

    reservationData = data;
  } catch (error) {
    logger.error("assistant.reserve_question_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "RESERVE_FAILED",
      ...describeError(error),
    });
    captureAssistantException(error, "RESERVE_FAILED", "reserve_question");
    throw new AppError("SERVICE_UNAVAILABLE");
  }

  const reservation = parseReservation(reservationData);

  if (!reservation) {
    throw new AppError("SERVICE_UNAVAILABLE");
  }

  if (!reservation.allowed) {
    await writeAuditLog({
      actorUserId: userId,
      organizationId,
      action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        condominium_id: condominiumId,
        scope: reservation.scope ?? "user_hour",
        limit: reservation.limit ?? 0,
      },
    });

    logger.warn("assistant.usage_limit_exceeded", {
      userId,
      organizationId,
      condominiumId,
      conversationId: conversation?.id,
      action: "ask_question",
      errorCode: "AI_USAGE_LIMIT_EXCEEDED",
    });

    throw new AppError("AI_USAGE_LIMIT_EXCEEDED", {
      userMessage: buildLimitMessage(reservation),
    });
  }

  const questionAuditMetadata: Record<string, unknown> = {
    condominium_id: condominiumId,
    question_char_length: question.length,
  };

  if (conversation?.id) {
    questionAuditMetadata.conversation_id = conversation.id;
  }

  await writeAuditLog({
    actorUserId: userId,
    organizationId,
    action: AUDIT_ACTIONS.AI_QUESTION_ASKED,
    resourceType: "condominium",
    resourceId: condominiumId,
    metadata: questionAuditMetadata,
  });

  let provider: AiProvider;

  try {
    provider = dependencies.provider ?? getAiProvider();
  } catch (error) {
    if (error instanceof AppError && error.code === "AI_NOT_CONFIGURED") {
      throw error;
    }
    throw new AppError("AI_PROVIDER_UNAVAILABLE", { cause: error });
  }

  // Embedding da pergunta
  const embeddingStartedAt = now();
  let embedding: number[] | undefined;

  try {
    const embeddingResult = await provider.embedTexts([question]);
    embedding = embeddingResult.embeddings[0];

    if (!embedding || embedding.length === 0) {
      throw new AiProviderError("invalid_response", "provider_invalid_embedding_response");
    }

    await logAiUsageCall({
      supabase,
      condominiumId,
      conversationId: conversation?.id ?? null,
      providerName: provider.name,
      kind: "embedding",
      model: embeddingResult.model,
      status: "success",
      inputTokens: embeddingResult.usage?.inputTokens ?? null,
      outputTokens: null,
      durationMs: Math.max(0, now() - embeddingStartedAt),
    });
  } catch (error) {
    const mapped = mapProviderError(error);

    await logAiUsageCall({
      supabase,
      condominiumId,
      conversationId: conversation?.id ?? null,
      providerName: provider.name,
      kind: "embedding",
      model: null,
      status: mapped.usageStatus,
      errorCode: mapped.usageErrorCode,
      durationMs: Math.max(0, now() - embeddingStartedAt),
    });
    await writeAuditLog({
      actorUserId: userId,
      organizationId,
      action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        condominium_id: condominiumId,
        operation: "embedding",
        error_code: mapped.usageErrorCode,
      },
    });

    logger.error("assistant.provider_failed", {
      userId,
      organizationId,
      condominiumId,
      conversationId: conversation?.id,
      action: "embed_question",
      durationMs: Math.max(0, now() - startedAt),
      errorCode: mapped.usageErrorCode,
    });
    captureAssistantException(error, mapped.usageErrorCode, "embedding");

    throw new AppError("AI_PROVIDER_UNAVAILABLE");
  }

  // Busca vetorial filtrada por condomínio (RLS + filtro explícito no RPC)
  let chunks: RetrievedChunk[];

  try {
    const { data, error } = await supabase.rpc("match_document_chunks", {
      p_condominium_id: condominiumId,
      p_query_embedding: JSON.stringify(embedding),
      p_match_count: config.retrievalTopK,
      p_min_similarity: config.minSimilarity,
    });

    if (error) {
      throw error;
    }

    chunks = parseRetrievedChunks(data);
  } catch (error) {
    logger.error("assistant.retrieval_failed", {
      userId,
      organizationId,
      condominiumId,
      conversationId: conversation?.id,
      errorCode: "RETRIEVAL_FAILED",
      ...describeError(error),
    });
    captureAssistantException(error, "RETRIEVAL_FAILED", "retrieval");
    throw new AppError("SERVICE_UNAVAILABLE");
  }

  let abstained = false;
  let answerContent: string;
  let citations: AssistantCitation[] = [];
  let model: string | null = null;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;

  if (chunks.length === 0) {
    abstained = true;
    answerContent = ABSTENTION_MESSAGE;
  } else {
    let history: AiChatTurn[] = [];

    if (conversation) {
      const priorMessages = await listMessagesForConversation(supabase, conversation.id);
      history = buildHistoryForModel(
        priorMessages.map((message) => ({ role: message.role, content: message.content })),
        { limit: AI_HISTORY_MESSAGE_LIMIT, charLimit: AI_HISTORY_CHAR_LIMIT },
      );
    }

    const chatStartedAt = now();

    try {
      const chatResult = await provider.generateAnswer({
        system: ASSISTANT_SYSTEM_PROMPT,
        history,
        question: buildQuestionPrompt(question, chunks),
      });

      const mappedAnswer = mapAnswerCitations(chatResult.content, chunks);
      answerContent = mappedAnswer.content;
      citations = mappedAnswer.citations;
      model = chatResult.model;
      inputTokens = chatResult.usage?.inputTokens ?? null;
      outputTokens = chatResult.usage?.outputTokens ?? null;

      await logAiUsageCall({
        supabase,
        condominiumId,
        conversationId: conversation?.id ?? null,
        providerName: provider.name,
        kind: "chat",
        model: chatResult.model,
        status: "success",
        inputTokens,
        outputTokens,
        durationMs: Math.max(0, now() - chatStartedAt),
      });
    } catch (error) {
      const mapped = mapProviderError(error);

      await logAiUsageCall({
        supabase,
        condominiumId,
        conversationId: conversation?.id ?? null,
        providerName: provider.name,
        kind: "chat",
        model: null,
        status: mapped.usageStatus,
        errorCode: mapped.usageErrorCode,
        durationMs: Math.max(0, now() - chatStartedAt),
      });
      await writeAuditLog({
        actorUserId: userId,
        organizationId,
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        resourceType: "condominium",
        resourceId: condominiumId,
        metadata: {
          condominium_id: condominiumId,
          operation: "chat",
          error_code: mapped.usageErrorCode,
        },
      });

      logger.error("assistant.provider_failed", {
        userId,
        organizationId,
        condominiumId,
        conversationId: conversation?.id,
        action: "generate_answer",
        durationMs: Math.max(0, now() - startedAt),
        errorCode: mapped.usageErrorCode,
      });
      captureAssistantException(error, mapped.usageErrorCode, "chat");

      throw new AppError("AI_PROVIDER_UNAVAILABLE");
    }
  }

  // Persistência (conversa + mensagens) com RLS privada do usuário
  try {
    let conversationId = conversation?.id ?? null;

    if (!conversationId) {
      const title = question.replace(/\s+/g, " ").trim().slice(0, 80) || "Nova conversa";
      const { data: created, error: createError } = await supabase
        .from("conversations")
        .insert({ condominium_id: condominiumId, title })
        .select("id")
        .single();

      if (createError || !created) {
        throw createError ?? new Error("conversation_insert_failed");
      }

      const createdRecord = created as unknown as { id?: unknown };

      if (typeof createdRecord.id !== "string") {
        throw new Error("conversation_insert_invalid");
      }

      conversationId = createdRecord.id;
    } else {
      // atualiza updated_at via trigger set_updated_at (reordena histórico)
      const { error: touchError } = await supabase
        .from("conversations")
        .update({ title: conversation?.title ?? "Nova conversa" })
        .eq("id", conversationId)
        .eq("condominium_id", condominiumId);

      if (touchError) {
        throw touchError;
      }
    }

    const { data: userMessageData, error: userMessageError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        role: "user",
        content: question,
        citations: [],
      })
      .select(MESSAGE_SELECT)
      .single();

    if (userMessageError || !userMessageData) {
      throw userMessageError ?? new Error("user_message_insert_failed");
    }

    const { data: assistantMessageData, error: assistantMessageError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        role: "assistant",
        content: answerContent,
        citations,
        model,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
      })
      .select(MESSAGE_SELECT)
      .single();

    if (assistantMessageError || !assistantMessageData) {
      throw assistantMessageError ?? new Error("assistant_message_insert_failed");
    }

    if (abstained) {
      await writeAuditLog({
        actorUserId: userId,
        organizationId,
        action: AUDIT_ACTIONS.AI_ANSWER_ABSTAINED,
        resourceType: "conversation",
        resourceId: conversationId,
        metadata: {
          condominium_id: condominiumId,
          reason: ABSTENTION_REASON_INSUFFICIENT_EVIDENCE,
        },
      });
    } else {
      await writeAuditLog({
        actorUserId: userId,
        organizationId,
        action: AUDIT_ACTIONS.AI_ANSWER_GENERATED,
        resourceType: "conversation",
        resourceId: conversationId,
        metadata: {
          condominium_id: condominiumId,
          cited_sources: citations.length,
          abstained: false,
        },
      });
    }

    logger.info("assistant.question_completed", {
      userId,
      organizationId,
      condominiumId,
      conversationId,
      action: abstained ? "answer_abstained" : "answer_generated",
      durationMs: Math.max(0, now() - startedAt),
    });

    return {
      conversationId,
      questionMessage: toMessageView(userMessageData as unknown as MessageRow),
      answerMessage: toMessageView(assistantMessageData as unknown as MessageRow),
    };
  } catch (error) {
    logger.error("assistant.persistence_failed", {
      userId,
      organizationId,
      condominiumId,
      conversationId: conversation?.id,
      errorCode: "PERSISTENCE_FAILED",
      ...describeError(error),
    });
    captureAssistantException(error, "PERSISTENCE_FAILED", "persistence");

    throw new AppError("SERVICE_UNAVAILABLE", {
      userMessage:
        "A resposta foi gerada, mas não foi possível salvar a conversa. Tente novamente.",
    });
  }
}

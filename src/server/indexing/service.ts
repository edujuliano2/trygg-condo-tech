import "server-only";

import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";

import { AI_EMBEDDING_BATCH_SIZE } from "@/lib/ai/config";
import { DOCUMENT_BUCKET } from "@/lib/documents/file-types";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseBearerClient, type SupabaseBearerClient } from "@/lib/supabase/bearer";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import { getAiProvider, isAiConfigured } from "@/server/ai/provider";
import {
  chunkDocumentPages,
  INDEXING_MIN_TEXT_CHARS,
  type DocumentChunk,
} from "@/server/indexing/chunker";
import { extractDocumentText } from "@/server/indexing/extract";

export interface DocumentIndexingTask {
  condominiumId: string;
  documentId: string;
  userId: string;
  accessToken: string;
}

export interface DocumentIndexingResult {
  status: "indexed" | "failed" | "skipped";
  chunkCount?: number;
  errorCode?: string;
}

export interface IndexingServiceDependencies {
  supabase?: SupabaseBearerClient;
  provider?: AiProvider;
  isAiConfigured?: () => boolean;
  now?: () => number;
}

interface ClaimedDocument {
  documentId: string;
  storagePath: string;
  mimeType: string;
}

class IndexingError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "IndexingError";
    this.code = code;
  }
}

const CHUNK_INSERT_BATCH_SIZE = 32;

function parseClaimedDocument(data: unknown): ClaimedDocument | null {
  let value = data;

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }

  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (typeof record.storage_path !== "string" || typeof record.mime_type !== "string") {
    return null;
  }

  return {
    documentId: typeof record.document_id === "string" ? record.document_id : "",
    storagePath: record.storage_path,
    mimeType: record.mime_type,
  };
}

function mapProviderError(error: unknown): {
  code: string;
  usageErrorCode: string;
  status: "error" | "timeout";
} {
  if (error instanceof AiProviderError) {
    if (error.kind === "timeout") {
      return {
        code: "provider_unavailable",
        usageErrorCode: "provider_timeout",
        status: "timeout",
      };
    }
    if (error.kind === "invalid_response") {
      return { code: "embedding_failed", usageErrorCode: error.code, status: "error" };
    }
    return { code: "provider_unavailable", usageErrorCode: error.code, status: "error" };
  }

  if (error && typeof error === "object" && "code" in error && error.code === "AI_NOT_CONFIGURED") {
    return {
      code: "provider_not_configured",
      usageErrorCode: "provider_not_configured",
      status: "error",
    };
  }

  return { code: "embedding_failed", usageErrorCode: "embedding_failed", status: "error" };
}

async function logAiUsageCall(params: {
  supabase: SupabaseBearerClient;
  condominiumId: string;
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
      p_conversation_id: null,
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

async function finishDocument(
  supabase: SupabaseBearerClient,
  task: DocumentIndexingTask,
  status: "indexed" | "failed",
  errorCode: string | null,
): Promise<void> {
  try {
    await supabase.rpc("finish_document_indexing", {
      p_condominium_id: task.condominiumId,
      p_document_id: task.documentId,
      p_status: status,
      p_error_code: errorCode,
    });
  } catch (error) {
    logger.warn("document.indexing_finish_failed", {
      action: "index_document",
      errorCode: "INDEXING_FINISH_FAILED",
      condominiumId: task.condominiumId,
      documentId: task.documentId,
      ...describeError(error),
    });
  }
}

async function deleteChunksBestEffort(
  supabase: SupabaseBearerClient,
  task: DocumentIndexingTask,
): Promise<void> {
  try {
    await supabase.rpc("delete_document_chunks", {
      p_condominium_id: task.condominiumId,
      p_document_id: task.documentId,
    });
  } catch {
    // limpeza best effort; o estado de falha é registrado em finishDocument
  }
}

interface EmbeddedChunk {
  chunkIndex: number;
  pageNumber: number | null;
  content: string;
  embedding: number[];
}

const EMBEDDING_BATCH_CONCURRENCY = 2;

async function embedBatch(params: {
  supabase: SupabaseBearerClient;
  task: DocumentIndexingTask;
  provider: AiProvider;
  batch: DocumentChunk[];
  now: () => number;
}): Promise<EmbeddedChunk[]> {
  const batchStartedAt = params.now();

  try {
    const result = await params.provider.embedTexts(params.batch.map((chunk) => chunk.content));

    await logAiUsageCall({
      supabase: params.supabase,
      condominiumId: params.task.condominiumId,
      providerName: params.provider.name,
      kind: "embedding",
      model: result.model,
      status: "success",
      inputTokens: result.usage?.inputTokens ?? null,
      outputTokens: null,
      durationMs: Math.max(0, params.now() - batchStartedAt),
    });

    if (result.embeddings.length !== params.batch.length) {
      throw new IndexingError("embedding_failed");
    }

    return params.batch.map((chunk, index) => {
      const vector = result.embeddings[index];

      if (!Array.isArray(vector) || vector.length === 0) {
        throw new IndexingError("embedding_failed");
      }

      return {
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        content: chunk.content,
        embedding: vector,
      };
    });
  } catch (error) {
    if (error instanceof IndexingError) {
      throw error;
    }

    const mapped = mapProviderError(error);

    await logAiUsageCall({
      supabase: params.supabase,
      condominiumId: params.task.condominiumId,
      providerName: params.provider.name,
      kind: "embedding",
      model: null,
      status: mapped.status,
      errorCode: mapped.usageErrorCode,
      durationMs: Math.max(0, params.now() - batchStartedAt),
    });

    throw new IndexingError(mapped.code);
  }
}

/**
 * Gera embeddings em lotes com concorrência limitada (2 lotes simultâneos),
 * preservando a ordem dos chunks e registrando consumo por lote.
 */
async function embedChunks(params: {
  supabase: SupabaseBearerClient;
  task: DocumentIndexingTask;
  provider: AiProvider;
  chunks: DocumentChunk[];
  now: () => number;
}): Promise<EmbeddedChunk[]> {
  const batches: DocumentChunk[][] = [];

  for (let start = 0; start < params.chunks.length; start += AI_EMBEDDING_BATCH_SIZE) {
    batches.push(params.chunks.slice(start, start + AI_EMBEDDING_BATCH_SIZE));
  }

  if (batches.length === 0) {
    return [];
  }

  const results: EmbeddedChunk[][] = new Array(batches.length);
  let nextBatchIndex = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const currentIndex = nextBatchIndex;
      nextBatchIndex += 1;

      if (currentIndex >= batches.length) {
        return;
      }

      const batch = batches[currentIndex];

      if (!batch) {
        return;
      }

      results[currentIndex] = await embedBatch({
        supabase: params.supabase,
        task: params.task,
        provider: params.provider,
        batch,
        now: params.now,
      });
    }
  }

  const workerCount = Math.min(EMBEDDING_BATCH_CONCURRENCY, batches.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results.flat();
}

async function saveChunks(
  supabase: SupabaseBearerClient,
  task: DocumentIndexingTask,
  chunks: EmbeddedChunk[],
): Promise<void> {
  for (let start = 0; start < chunks.length; start += CHUNK_INSERT_BATCH_SIZE) {
    const batch = chunks.slice(start, start + CHUNK_INSERT_BATCH_SIZE);
    const payload = batch.map((chunk) => ({
      chunk_index: chunk.chunkIndex,
      page_number: chunk.pageNumber,
      content: chunk.content,
      embedding: chunk.embedding,
    }));

    const { error } = await supabase.rpc("insert_document_chunks", {
      p_condominium_id: task.condominiumId,
      p_document_id: task.documentId,
      p_chunks: payload,
    });

    if (error) {
      throw new IndexingError("unknown");
    }
  }
}

/**
 * Pipeline de indexação (D-16/D-17): claim atômico → download do Storage
 * privado → extração → chunking → embeddings → chunks → finish (indexed/failed).
 * Em qualquer falha remove chunks parciais e marca o documento como `failed`.
 */
export async function processDocumentIndexing(
  task: DocumentIndexingTask,
  dependencies: IndexingServiceDependencies = {},
): Promise<DocumentIndexingResult> {
  const now = dependencies.now ?? (() => Date.now());
  const startedAt = now();
  const supabase = dependencies.supabase ?? createSupabaseBearerClient(task.accessToken);
  const configured = dependencies.isAiConfigured ? dependencies.isAiConfigured() : isAiConfigured();
  let claimed = false;

  logger.info("document.indexing_started", {
    action: "index_document",
    condominiumId: task.condominiumId,
    documentId: task.documentId,
    userId: task.userId,
  });

  try {
    const claimResult = await supabase.rpc("claim_document_for_indexing", {
      p_condominium_id: task.condominiumId,
      p_document_id: task.documentId,
    });

    if (claimResult.error) {
      throw new IndexingError("unknown");
    }

    const document = parseClaimedDocument(claimResult.data);

    if (!document) {
      logger.info("document.indexing_skipped", {
        action: "index_document",
        condominiumId: task.condominiumId,
        documentId: task.documentId,
        userId: task.userId,
        errorCode: "CLAIM_NOT_AVAILABLE",
      });
      return { status: "skipped" };
    }

    claimed = true;

    if (!configured) {
      throw new IndexingError("provider_not_configured");
    }

    const provider = dependencies.provider ?? getAiProvider();

    const downloadStartedAt = now();
    const { data: blob, error: downloadError } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .download(document.storagePath);

    if (downloadError || !blob) {
      throw new IndexingError("download_failed");
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    const downloadMs = Math.max(0, now() - downloadStartedAt);

    const extractStartedAt = now();
    const extracted = await extractDocumentText({ buffer, mimeType: document.mimeType });
    const extractMs = Math.max(0, now() - extractStartedAt);

    const chunkStartedAt = now();
    const chunking = chunkDocumentPages(extracted.pages);
    const chunkMs = Math.max(0, now() - chunkStartedAt);

    if (chunking.chunks.length === 0 || chunking.totalChars < INDEXING_MIN_TEXT_CHARS) {
      throw new IndexingError("no_extractable_text");
    }

    const embedStartedAt = now();
    const embedded = await embedChunks({
      supabase,
      task,
      provider,
      chunks: chunking.chunks,
      now,
    });
    const embedMs = Math.max(0, now() - embedStartedAt);

    const saveStartedAt = now();
    const deleteResult = await supabase.rpc("delete_document_chunks", {
      p_condominium_id: task.condominiumId,
      p_document_id: task.documentId,
    });

    if (deleteResult.error) {
      throw new IndexingError("unknown");
    }

    await saveChunks(supabase, task, embedded);
    await finishDocument(supabase, task, "indexed", null);
    const saveMs = Math.max(0, now() - saveStartedAt);

    logger.info("document.indexing_completed", {
      action: "index_document",
      durationMs: Math.max(0, now() - startedAt),
      downloadMs,
      extractMs,
      chunkMs,
      embedMs,
      saveMs,
      chunkCount: embedded.length,
      condominiumId: task.condominiumId,
      documentId: task.documentId,
      userId: task.userId,
    });

    return { status: "indexed", chunkCount: embedded.length };
  } catch (error) {
    const errorCode =
      error instanceof IndexingError
        ? error.code
        : error instanceof AiProviderError
          ? mapProviderError(error).code
          : error instanceof Error && "code" in error && error.code === "AI_NOT_CONFIGURED"
            ? "provider_not_configured"
            : "unknown";

    if (claimed) {
      await deleteChunksBestEffort(supabase, task);
      await finishDocument(supabase, task, "failed", errorCode);
    }

    logger.error("document.indexing_failed", {
      action: "index_document",
      durationMs: Math.max(0, now() - startedAt),
      errorCode,
      condominiumId: task.condominiumId,
      documentId: task.documentId,
      userId: task.userId,
      ...(error instanceof Error ? { errorName: error.name } : {}),
    });

    try {
      Sentry.captureException(error, {
        tags: { feature: "documents-indexing", errorCode },
      });
    } catch {
      // Sentry indisponível não altera o fluxo.
    }

    return { status: "failed", errorCode };
  }
}

/**
 * Agenda a indexação após a resposta da Server Action (`after()` do Next 16).
 * Não lança erros para o chamador.
 */
export function scheduleDocumentIndexing(task: DocumentIndexingTask): void {
  logger.info("document.indexing_scheduled", {
    action: "index_document",
    condominiumId: task.condominiumId,
    documentId: task.documentId,
    userId: task.userId,
  });

  after(async () => {
    try {
      await processDocumentIndexing(task);
    } catch (error) {
      logger.error("document.indexing_unhandled_error", {
        action: "index_document",
        errorCode: "unknown",
        condominiumId: task.condominiumId,
        documentId: task.documentId,
        userId: task.userId,
        ...describeError(error),
      });
    }
  });
}

import { beforeEach, describe, expect, it, vi } from "vitest";

const { afterMock, captureExceptionMock } = vi.hoisted(() => ({
  afterMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: afterMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import type { SupabaseBearerClient } from "@/lib/supabase/bearer";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import {
  processDocumentIndexing,
  scheduleDocumentIndexing,
  type DocumentIndexingTask,
} from "@/server/indexing/service";

const TASK: DocumentIndexingTask = {
  condominiumId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  documentId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  accessToken: "test-access-token-placeholder",
};

const LONG_TEXT = "Contrato: horário da portaria 24 horas por dia e regras de convivência. ".repeat(
  70,
);

interface FakeSupabaseOptions {
  claim?: unknown;
  content?: string;
  downloadError?: boolean;
  failRpc?: Record<string, boolean>;
}

function makeBlob(content: string): Blob {
  const bytes = new TextEncoder().encode(content);
  return {
    arrayBuffer: async () => bytes.buffer,
  } as unknown as Blob;
}

function makeSupabase(options: FakeSupabaseOptions = {}) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const defaultClaim = {
    document_id: TASK.documentId,
    storage_bucket: "condominium-documents",
    storage_path: `${TASK.condominiumId}/${TASK.documentId}/file.txt`,
    mime_type: "text/plain",
    title: "Contrato",
  };

  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });

    if (options.failRpc?.[fn]) {
      return { data: null, error: { message: "rpc_failed" } };
    }

    switch (fn) {
      case "claim_document_for_indexing":
        return { data: options.claim === undefined ? defaultClaim : options.claim, error: null };
      case "delete_document_chunks":
        return { data: 0, error: null };
      case "insert_document_chunks":
        return { data: (args.p_chunks as unknown[]).length, error: null };
      case "finish_document_indexing":
        return { data: true, error: null };
      case "log_ai_usage_call":
        return { data: "usage-id", error: null };
      default:
        return { data: null, error: null };
    }
  });

  const download = vi.fn(async () => {
    if (options.downloadError) {
      return { data: null, error: { message: "not_found" } };
    }
    return { data: makeBlob(options.content ?? LONG_TEXT), error: null };
  });
  const from = vi.fn(() => ({ download }));

  const client = { rpc, storage: { from } } as unknown as SupabaseBearerClient;

  return { client, rpc, download, calls };
}

function makeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return {
    name: "openai",
    embedTexts: vi.fn(async (texts: string[]) => ({
      embeddings: texts.map(() => Array.from({ length: 1536 }, () => 0.1)),
      model: "text-embedding-3-small",
      usage: { inputTokens: 12 },
    })),
    generateAnswer: vi.fn(),
    ...overrides,
  } as AiProvider;
}

function callsFor(calls: Array<{ fn: string; args: Record<string, unknown> }>, fn: string) {
  return calls.filter((call) => call.fn === fn);
}

beforeEach(() => {
  afterMock.mockReset();
  captureExceptionMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("processDocumentIndexing", () => {
  it("indexa TXT: claim → download → chunk → embeddings → chunks → finish indexed", async () => {
    const fake = makeSupabase();
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result.status).toBe("indexed");
    expect(result.chunkCount).toBeGreaterThan(0);
    expect(provider.embedTexts).toHaveBeenCalled();

    const order = fake.calls.map((call) => call.fn);
    expect(order[0]).toBe("claim_document_for_indexing");
    expect(order).toContain("delete_document_chunks");
    expect(order).toContain("insert_document_chunks");
    expect(order).toContain("log_ai_usage_call");
    expect(order[order.length - 1]).toBe("finish_document_indexing");

    const finish = callsFor(fake.calls, "finish_document_indexing")[0];
    expect(finish?.args).toMatchObject({
      p_condominium_id: TASK.condominiumId,
      p_document_id: TASK.documentId,
      p_status: "indexed",
      p_error_code: null,
    });

    const insert = callsFor(fake.calls, "insert_document_chunks")[0];
    const chunks = insert?.args.p_chunks as Array<Record<string, unknown>>;
    expect(chunks[0]).toMatchObject({ chunk_index: 0, page_number: null });
    expect(Array.isArray(chunks[0]?.embedding)).toBe(true);
    expect((chunks[0]?.embedding as number[]).length).toBe(1536);

    const usage = callsFor(fake.calls, "log_ai_usage_call")[0];
    expect(usage?.args).toMatchObject({
      p_kind: "embedding",
      p_provider: "openai",
      p_model: "text-embedding-3-small",
      p_status: "success",
      p_input_tokens: 12,
    });
  });

  it("retorna skipped quando o claim não retorna documento (já indexado/em andamento)", async () => {
    const fake = makeSupabase({ claim: null });
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result.status).toBe("skipped");
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(fake.download).not.toHaveBeenCalled();
    expect(fake.calls.map((call) => call.fn)).toEqual(["claim_document_for_indexing"]);
  });

  it("marca failed provider_not_configured sem chamar provedor/Storage", async () => {
    const fake = makeSupabase();
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => false,
    });

    expect(result).toEqual({ status: "failed", errorCode: "provider_not_configured" });
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(fake.download).not.toHaveBeenCalled();
    expect(callsFor(fake.calls, "finish_document_indexing")[0]?.args).toMatchObject({
      p_status: "failed",
      p_error_code: "provider_not_configured",
    });
    expect(callsFor(fake.calls, "delete_document_chunks")).toHaveLength(1);
  });

  it("marca failed no_extractable_text para documento sem texto suficiente", async () => {
    const fake = makeSupabase({ content: "oi" });
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result).toEqual({ status: "failed", errorCode: "no_extractable_text" });
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(callsFor(fake.calls, "finish_document_indexing")[0]?.args).toMatchObject({
      p_status: "failed",
      p_error_code: "no_extractable_text",
    });
  });

  it("marca failed download_failed quando o objeto não é encontrado no Storage", async () => {
    const fake = makeSupabase({ downloadError: true });
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result).toEqual({ status: "failed", errorCode: "download_failed" });
    expect(provider.embedTexts).not.toHaveBeenCalled();
  });

  it("trata falha/timeout do provedor: registra ai_usage erro/timeout, limpa chunks e marca failed", async () => {
    const fake = makeSupabase();
    const provider = makeProvider({
      embedTexts: vi.fn(async () => {
        throw new AiProviderError("timeout", "provider_timeout");
      }),
    });

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result).toEqual({ status: "failed", errorCode: "provider_unavailable" });

    const usage = callsFor(fake.calls, "log_ai_usage_call")[0];
    expect(usage?.args).toMatchObject({
      p_kind: "embedding",
      p_status: "timeout",
      p_error_code: "provider_timeout",
    });

    expect(callsFor(fake.calls, "finish_document_indexing")[0]?.args).toMatchObject({
      p_status: "failed",
      p_error_code: "provider_unavailable",
    });
    expect(callsFor(fake.calls, "delete_document_chunks")).toHaveLength(1);
    expect(callsFor(fake.calls, "insert_document_chunks")).toHaveLength(0);
  });

  it("processa múltiplos lotes de embedding com concorrência limitada preservando todos os chunks", async () => {
    const largeContent = "Contrato de portaria e regras de convivência do condomínio. ".repeat(
      1200,
    );
    const fake = makeSupabase({ content: largeContent });
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result.status).toBe("indexed");
    const embedCalls = (provider.embedTexts as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(embedCalls).toBeGreaterThanOrEqual(2);
    expect(result.chunkCount).toBeGreaterThan(64);

    const insertCalls = callsFor(fake.calls, "insert_document_chunks");
    const insertedTotal = insertCalls.reduce(
      (total, call) => total + (call.args.p_chunks as unknown[]).length,
      0,
    );
    expect(insertedTotal).toBe(result.chunkCount);
    insertCalls.forEach((call) => {
      expect((call.args.p_chunks as unknown[]).length).toBeLessThanOrEqual(32);
    });
    expect(callsFor(fake.calls, "log_ai_usage_call").length).toBe(embedCalls);
  });

  it("marca failed unknown quando a gravação de chunks falha", async () => {
    const fake = makeSupabase({ failRpc: { insert_document_chunks: true } });
    const provider = makeProvider();

    const result = await processDocumentIndexing(TASK, {
      supabase: fake.client,
      provider,
      isAiConfigured: () => true,
    });

    expect(result).toEqual({ status: "failed", errorCode: "unknown" });
    expect(callsFor(fake.calls, "finish_document_indexing")[0]?.args).toMatchObject({
      p_status: "failed",
      p_error_code: "unknown",
    });
  });
});

describe("scheduleDocumentIndexing", () => {
  it("agenda o processamento via after() sem bloquear a ação", () => {
    scheduleDocumentIndexing(TASK);

    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(typeof afterMock.mock.calls[0]?.[0]).toBe("function");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const { writeAuditLogMock, captureExceptionMock } = vi.hoisted(() => ({
  writeAuditLogMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import type { AiConfig } from "@/lib/ai/config";
import { AppError } from "@/lib/errors";
import type { AssistantSupabaseClient } from "@/server/assistant/service";
import {
  askAssistantQuestion,
  getCondominiumIndexingSummary,
  parseStoredCitations,
  toMessageView,
} from "@/server/assistant/service";
import { ABSTENTION_MESSAGE } from "@/server/assistant/answer";
import type { ConversationRow, MessageRow } from "@/server/assistant/types";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CONDO = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DOC = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CONV = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const NEW_CONV = "11111111-1111-4111-8111-111111111111";

const CONFIG: AiConfig = {
  configured: true,
  chatModel: "gpt-4o-mini",
  embeddingModel: "text-embedding-3-small",
  userHourlyLimit: 20,
  orgMonthlyLimit: 300,
  retrievalTopK: 8,
  minSimilarity: 0.3,
};

const MOCK_CHUNK = {
  chunk_id: "chunk-1",
  document_id: DOC,
  document_title: "Contrato",
  content: "A portaria funciona 24 horas por dia.",
  page_number: 1,
  chunk_index: 0,
  similarity: 0.92,
};

interface FakeOptions {
  indexedCount?: number;
  conversation?: ConversationRow | null;
  conversationList?: ConversationRow[];
  messageList?: MessageRow[];
  createdConversationId?: string;
  deleteResult?: unknown;
  failMessageInsert?: boolean;
  rpcHandler: (fn: string, args: Record<string, unknown>) => unknown;
}

function createFakeSupabase(options: FakeOptions) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const dbCalls: Array<{ table: string; op: string; payload?: unknown }> = [];
  let messageCounter = 0;

  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    try {
      const result = options.rpcHandler(fn, args);
      if (
        result &&
        typeof result === "object" &&
        "error" in (result as Record<string, unknown>) &&
        "data" in (result as Record<string, unknown>)
      ) {
        return result;
      }
      return { data: result, error: null };
    } catch (error) {
      return { data: null, error };
    }
  });

  const from = vi.fn((table: string) => {
    let op = "select";
    let payload: unknown;
    let mode: "list" | "single" | "maybeSingle" = "list";

    function resolveResult() {
      if (table === "condominium_documents") {
        return { data: null, error: null, count: options.indexedCount ?? 1 };
      }

      if (table === "conversations") {
        if (op === "insert") {
          return { data: { id: options.createdConversationId ?? NEW_CONV }, error: null };
        }
        if (op === "update") {
          return { data: null, error: null };
        }
        if (op === "delete") {
          return {
            data: options.deleteResult === undefined ? { id: CONV } : options.deleteResult,
            error: null,
          };
        }
        if (mode === "maybeSingle") {
          return { data: options.conversation ?? null, error: null };
        }
        return { data: options.conversationList ?? [], error: null };
      }

      if (table === "messages") {
        if (op === "insert") {
          if (options.failMessageInsert) {
            return { data: null, error: { message: "insert failed" } };
          }
          messageCounter += 1;
          const record = payload as Record<string, unknown>;
          return {
            data: {
              id: `msg-${messageCounter}`,
              conversation_id: record.conversation_id,
              role: record.role,
              content: record.content,
              citations: record.citations ?? [],
              model: record.model ?? null,
              input_tokens: record.input_tokens ?? null,
              output_tokens: record.output_tokens ?? null,
              created_at: `2026-12-29T12:00:0${messageCounter}Z`,
            },
            error: null,
          };
        }
        return { data: options.messageList ?? [], error: null };
      }

      return { data: null, error: null };
    }

    const builder = {
      select: () => builder,
      insert: (value: unknown) => {
        op = "insert";
        payload = value;
        dbCalls.push({ table, op, payload: value });
        return builder;
      },
      update: (value: unknown) => {
        op = "update";
        payload = value;
        dbCalls.push({ table, op, payload: value });
        return builder;
      },
      delete: () => {
        op = "delete";
        dbCalls.push({ table, op });
        return builder;
      },
      eq: () => builder,
      order: () => builder,
      limit: () => builder,
      single: async () => resolveResult(),
      maybeSingle: async () => {
        mode = "maybeSingle";
        return resolveResult();
      },
      then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
        Promise.resolve(resolveResult()).then(onFulfilled, onRejected),
    };

    return builder;
  });

  return {
    client: { rpc, from } as unknown as AssistantSupabaseClient,
    rpcCalls,
    dbCalls,
  };
}

function baseRpcHandler(overrides: Record<string, unknown> = {}) {
  return (fn: string, args: Record<string, unknown>): unknown => {
    if (Object.prototype.hasOwnProperty.call(overrides, fn)) {
      const value = overrides[fn];
      return typeof value === "function"
        ? (value as (args: Record<string, unknown>) => unknown)(args)
        : value;
    }
    switch (fn) {
      case "reserve_ai_question":
        return { allowed: true, usage_id: "usage-1" };
      case "match_document_chunks":
        return [MOCK_CHUNK];
      case "log_ai_usage_call":
        return "usage-call-id";
      default:
        return null;
    }
  };
}

function makeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return {
    name: "openai",
    embedTexts: vi.fn(async () => ({
      embeddings: [[0.1, 0.2, 0.3]],
      model: "text-embedding-3-small",
      usage: { inputTokens: 15 },
    })),
    generateAnswer: vi.fn(async () => ({
      content: "A portaria funciona 24h [1].",
      model: "gpt-4o-mini",
      usage: { inputTokens: 120, outputTokens: 25 },
    })),
    ...overrides,
  } as AiProvider;
}

function auditActions() {
  return writeAuditLogMock.mock.calls.map((call) => (call[0] as { action: string }).action);
}

function rpcCallsFor(calls: Array<{ fn: string; args: Record<string, unknown> }>, fn: string) {
  return calls.filter((call) => call.fn === fn);
}

const baseInput = {
  userId: USER,
  organizationId: ORG,
  condominiumId: CONDO,
  question: "Qual o horário da portaria?",
};

beforeEach(() => {
  writeAuditLogMock.mockReset();
  writeAuditLogMock.mockResolvedValue(true);
  captureExceptionMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("askAssistantQuestion", () => {
  it("executa o fluxo completo: limite → embedding → busca → chat → citações → persistência → auditoria", async () => {
    const fake = createFakeSupabase({ rpcHandler: baseRpcHandler() });
    const provider = makeProvider();

    const result = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput },
      { config: CONFIG, provider, isAiConfigured: () => true },
    );

    expect(result.conversationId).toBe(NEW_CONV);
    expect(result.questionMessage.role).toBe("user");
    expect(result.questionMessage.content).toBe(baseInput.question);
    expect(result.answerMessage.role).toBe("assistant");
    expect(result.answerMessage.content).toBe("A portaria funciona 24h [1].");
    expect(result.answerMessage.citations).toHaveLength(1);
    expect(result.answerMessage.citations[0]).toMatchObject({
      index: 1,
      document_id: DOC,
      document_title: "Contrato",
      page_number: 1,
    });

    expect(rpcCallsFor(fake.rpcCalls, "reserve_ai_question")[0]?.args).toMatchObject({
      p_condominium_id: CONDO,
      p_user_hour_limit: 20,
      p_org_month_limit: 300,
    });

    const matchCall = rpcCallsFor(fake.rpcCalls, "match_document_chunks")[0];
    expect(matchCall?.args).toMatchObject({
      p_condominium_id: CONDO,
      p_match_count: 8,
      p_min_similarity: 0.3,
    });
    expect(typeof matchCall?.args.p_query_embedding).toBe("string");

    expect(provider.generateAnswer).toHaveBeenCalledTimes(1);
    const generateInput = (provider.generateAnswer as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as {
      system: string;
      history: unknown[];
      question: string;
    };
    expect(generateInput.system).toContain("NÃO CONFIÁVEIS");
    expect(generateInput.history).toEqual([]);
    expect(generateInput.question).toContain("<trechos>");
    expect(generateInput.question).toContain("Qual o horário da portaria?");

    const usageCalls = rpcCallsFor(fake.rpcCalls, "log_ai_usage_call");
    expect(usageCalls.map((call) => call.args.p_kind)).toEqual(["embedding", "chat"]);
    expect(usageCalls[1]?.args).toMatchObject({
      p_model: "gpt-4o-mini",
      p_status: "success",
      p_input_tokens: 120,
      p_output_tokens: 25,
    });

    const inserts = fake.dbCalls.filter((call) => call.op === "insert");
    expect(inserts.map((call) => call.table)).toEqual(["conversations", "messages", "messages"]);
    const assistantInsert = inserts[2]?.payload as Record<string, unknown>;
    expect(assistantInsert).toMatchObject({
      role: "assistant",
      model: "gpt-4o-mini",
      input_tokens: 120,
      output_tokens: 25,
    });

    expect(auditActions()).toEqual(["ai.question_asked", "ai.answer_generated"]);
    const answerAudit = writeAuditLogMock.mock.calls[1]?.[0] as {
      metadata: Record<string, unknown>;
      resourceType: string;
    };
    expect(answerAudit.resourceType).toBe("conversation");
    expect(answerAudit.metadata).toMatchObject({ cited_sources: 1, abstained: false });
    expect(JSON.stringify(answerAudit.metadata)).not.toContain(baseInput.question);
  });

  it("abstém-se sem chamar o chat quando nenhum trecho atinge o limiar (ER-08)", async () => {
    const fake = createFakeSupabase({
      rpcHandler: baseRpcHandler({ match_document_chunks: [] }),
    });
    const provider = makeProvider();

    const result = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput },
      { config: CONFIG, provider, isAiConfigured: () => true },
    );

    expect(provider.embedTexts).toHaveBeenCalledTimes(1);
    expect(provider.generateAnswer).not.toHaveBeenCalled();
    expect(result.answerMessage.content).toBe(ABSTENTION_MESSAGE);
    expect(result.answerMessage.citations).toEqual([]);
    expect(auditActions()).toEqual(["ai.question_asked", "ai.answer_abstained"]);
    const usageCalls = rpcCallsFor(fake.rpcCalls, "log_ai_usage_call");
    expect(usageCalls).toHaveLength(1);
    expect(usageCalls[0]?.args.p_kind).toBe("embedding");
  });

  it("recusa quando não há documentos indexados (ER-02) sem chamar o provedor", async () => {
    const fake = createFakeSupabase({
      indexedCount: 0,
      rpcHandler: baseRpcHandler(),
    });
    const provider = makeProvider();

    await expect(
      askAssistantQuestion(
        { supabase: fake.client, ...baseInput },
        { config: CONFIG, provider, isAiConfigured: () => true },
      ),
    ).rejects.toMatchObject({ code: "AI_NO_INDEXED_DOCUMENTS" });

    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(rpcCallsFor(fake.rpcCalls, "reserve_ai_question")).toHaveLength(0);
  });

  it("lança AI_NOT_CONFIGURED quando não há chave configurada", async () => {
    const fake = createFakeSupabase({ rpcHandler: baseRpcHandler() });

    await expect(
      askAssistantQuestion(
        { supabase: fake.client, ...baseInput },
        { config: { ...CONFIG, configured: false }, isAiConfigured: () => false },
      ),
    ).rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("bloqueia pelo limite por usuário/hora com mensagem clara e auditoria (ER-04)", async () => {
    const fake = createFakeSupabase({
      rpcHandler: baseRpcHandler({
        reserve_ai_question: {
          allowed: false,
          scope: "user_hour",
          limit: 20,
          used: 20,
          retry_after_seconds: 180,
        },
      }),
    });
    const provider = makeProvider();

    const error = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput },
      { config: CONFIG, provider, isAiConfigured: () => true },
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("AI_USAGE_LIMIT_EXCEEDED");
    expect((error as AppError).userMessage).toBe(
      "Você atingiu o limite de 20 perguntas nesta hora. Tente novamente em 3 minutos.",
    );
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(auditActions()).toEqual(["ai.usage_limit_exceeded"]);
    expect(fake.dbCalls.filter((call) => call.op === "insert")).toHaveLength(0);
  });

  it("bloqueia pelo limite mensal da organização", async () => {
    const fake = createFakeSupabase({
      rpcHandler: baseRpcHandler({
        reserve_ai_question: {
          allowed: false,
          scope: "org_month",
          limit: 300,
          used: 300,
          retry_after_seconds: null,
        },
      }),
    });

    const error = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput },
      { config: CONFIG, provider: makeProvider(), isAiConfigured: () => true },
    ).catch((caught: unknown) => caught);

    expect((error as AppError).code).toBe("AI_USAGE_LIMIT_EXCEEDED");
    expect((error as AppError).userMessage).toBe(
      "Sua organização atingiu o limite de 300 perguntas neste mês.",
    );
  });

  it("trata falha do provedor no embedding: ai.provider_failed + AI_PROVIDER_UNAVAILABLE (D-23)", async () => {
    const fake = createFakeSupabase({ rpcHandler: baseRpcHandler() });
    const provider = makeProvider({
      embedTexts: vi.fn(async () => {
        throw new AiProviderError("timeout", "provider_timeout");
      }),
    });

    await expect(
      askAssistantQuestion(
        { supabase: fake.client, ...baseInput },
        { config: CONFIG, provider, isAiConfigured: () => true },
      ),
    ).rejects.toMatchObject({ code: "AI_PROVIDER_UNAVAILABLE" });

    const usage = rpcCallsFor(fake.rpcCalls, "log_ai_usage_call")[0];
    expect(usage?.args).toMatchObject({
      p_kind: "embedding",
      p_status: "timeout",
      p_error_code: "provider_timeout",
    });
    expect(auditActions()).toEqual(["ai.question_asked", "ai.provider_failed"]);
    expect(fake.dbCalls.filter((call) => call.op === "insert")).toHaveLength(0);
    expect(provider.generateAnswer).not.toHaveBeenCalled();
  });

  it("trata falha do provedor no chat sem persistir mensagens", async () => {
    const fake = createFakeSupabase({ rpcHandler: baseRpcHandler() });
    const provider = makeProvider({
      generateAnswer: vi.fn(async () => {
        throw new AiProviderError("rate_limited", "provider_rate_limited");
      }),
    });

    await expect(
      askAssistantQuestion(
        { supabase: fake.client, ...baseInput },
        { config: CONFIG, provider, isAiConfigured: () => true },
      ),
    ).rejects.toMatchObject({ code: "AI_PROVIDER_UNAVAILABLE" });

    const usageCalls = rpcCallsFor(fake.rpcCalls, "log_ai_usage_call");
    expect(usageCalls.map((call) => call.args.p_kind)).toEqual(["embedding", "chat"]);
    expect(usageCalls[1]?.args).toMatchObject({
      p_status: "error",
      p_error_code: "provider_rate_limited",
    });
    expect(auditActions()).toEqual(["ai.question_asked", "ai.provider_failed"]);
    expect(fake.dbCalls.filter((call) => call.op === "insert")).toHaveLength(0);
  });

  it("recusa conversa inexistente/de outro usuário (CONVERSATION_NOT_FOUND)", async () => {
    const fake = createFakeSupabase({
      conversation: null,
      rpcHandler: baseRpcHandler(),
    });

    await expect(
      askAssistantQuestion(
        { supabase: fake.client, ...baseInput, conversationId: CONV },
        { config: CONFIG, provider: makeProvider(), isAiConfigured: () => true },
      ),
    ).rejects.toMatchObject({ code: "CONVERSATION_NOT_FOUND" });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("continua conversa existente enviando no máximo as últimas 10 mensagens ao modelo", async () => {
    const conversation: ConversationRow = {
      id: CONV,
      condominium_id: CONDO,
      user_id: USER,
      title: "Conversa existente",
      created_at: "2026-12-29T10:00:00Z",
      updated_at: "2026-12-29T10:00:00Z",
    };
    const messageList: MessageRow[] = Array.from({ length: 12 }, (_, index) => ({
      id: `old-${index + 1}`,
      conversation_id: CONV,
      role: index % 2 === 0 ? "user" : "assistant",
      content: `mensagem ${index + 1}`,
      citations: [],
      model: null,
      input_tokens: null,
      output_tokens: null,
      created_at: `2026-12-29T10:00:${String(index).padStart(2, "0")}Z`,
    }));
    const fake = createFakeSupabase({
      conversation,
      messageList,
      rpcHandler: baseRpcHandler(),
    });
    const provider = makeProvider();

    const result = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput, conversationId: CONV },
      { config: CONFIG, provider, isAiConfigured: () => true },
    );

    expect(result.conversationId).toBe(CONV);
    const generateInput = (provider.generateAnswer as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[0] as {
      history: Array<{ content: string }>;
    };
    expect(generateInput.history).toHaveLength(10);
    expect(generateInput.history[0]?.content).toBe("mensagem 3");
    expect(generateInput.history[9]?.content).toBe("mensagem 12");
    expect(
      fake.dbCalls.some((call) => call.table === "conversations" && call.op === "update"),
    ).toBe(true);
    const messageInserts = fake.dbCalls.filter(
      (call) => call.table === "messages" && call.op === "insert",
    );
    expect(messageInserts[0]?.payload).toMatchObject({ conversation_id: CONV });
  });

  it("informa erro controlado quando a persistência falha (ER-09)", async () => {
    const fake = createFakeSupabase({
      failMessageInsert: true,
      rpcHandler: baseRpcHandler(),
    });

    const error = await askAssistantQuestion(
      { supabase: fake.client, ...baseInput },
      { config: CONFIG, provider: makeProvider(), isAiConfigured: () => true },
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("SERVICE_UNAVAILABLE");
    expect((error as AppError).userMessage).toMatch(/não foi possível salvar a conversa/i);
  });
});

describe("getCondominiumIndexingSummary", () => {
  it("conta documentos por estado de indexação do condomínio", async () => {
    const rows = [
      { indexing_status: "indexed" },
      { indexing_status: "indexed" },
      { indexing_status: "pending" },
      { indexing_status: "indexing" },
      { indexing_status: "failed" },
      { indexing_status: "not_indexed" },
      { indexing_status: "desconhecido" },
    ];
    const eq = vi.fn(async () => ({ data: rows, error: null }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const client = { from } as unknown as AssistantSupabaseClient;

    const summary = await getCondominiumIndexingSummary(client, CONDO);

    expect(from).toHaveBeenCalledWith("condominium_documents");
    expect(select).toHaveBeenCalledWith("indexing_status");
    expect(eq).toHaveBeenCalledWith("condominium_id", CONDO);
    expect(summary).toEqual({
      indexed: 2,
      pending: 1,
      indexing: 1,
      failed: 1,
      notIndexed: 2,
      total: 7,
    });
  });

  it("mapeia erro de consulta para SERVICE_UNAVAILABLE", async () => {
    const eq = vi.fn(async () => ({ data: null, error: { message: "db down" } }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));

    await expect(
      getCondominiumIndexingSummary({ from } as unknown as AssistantSupabaseClient, CONDO),
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("helpers de citações/mensagens", () => {
  it("parseStoredCitations valida o formato e ordena por índice", () => {
    const citations = parseStoredCitations([
      {
        index: 2,
        document_id: "d2",
        document_title: "B",
        page_number: null,
        chunk_index: 1,
        excerpt: "b",
      },
      {
        index: 1,
        document_id: "d1",
        document_title: "A",
        page_number: 3,
        chunk_index: 0,
        excerpt: "a",
      },
      { invalid: true },
    ]);
    expect(citations.map((citation) => citation.index)).toEqual([1, 2]);
  });

  it("toMessageView converte linha do banco", () => {
    const view = toMessageView({
      id: "m1",
      conversation_id: CONV,
      role: "assistant",
      content: "Resposta",
      citations: [],
      model: "gpt-4o-mini",
      input_tokens: 10,
      output_tokens: 5,
      created_at: "2026-12-29T12:00:00Z",
    });
    expect(view).toMatchObject({
      id: "m1",
      role: "assistant",
      content: "Resposta",
      model: "gpt-4o-mini",
    });
    expect(view.citations).toEqual([]);
  });
});

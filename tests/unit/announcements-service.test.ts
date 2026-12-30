import { beforeEach, describe, expect, it, vi } from "vitest";

const { auditMock } = vi.hoisted(() => ({ auditMock: vi.fn(async () => true) }));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: auditMock,
}));

vi.mock("@/server/ai/provider", () => ({
  isAiConfigured: vi.fn(() => false),
  getAiProvider: vi.fn(() => {
    throw new Error("AI_NOT_CONFIGURED");
  }),
}));

import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import {
  approveAnnouncementRecord,
  deleteAnnouncementRecord,
  generateAnnouncement,
  updateAnnouncementDraft,
} from "@/server/announcements/service";
import { AUDIT_ACTIONS } from "@/server/audit/events";

const CONDO = "11111111-1111-4111-8111-111111111111";
const ANNOUNCEMENT = "22222222-2222-4222-8222-222222222222";

type RpcResult = { data: unknown; error: unknown };

function rpcResponse(
  name: string,
  params: Record<string, unknown>,
  overrides: Record<string, RpcResult> = {},
): RpcResult {
  if (overrides[name]) {
    return overrides[name];
  }

  switch (name) {
    case "reserve_announcement_generation":
      return {
        data: {
          allowed: true,
          usage_id: "usage-1",
          user_used_hour: 1,
          user_limit_hour: 10,
          org_used_month: 1,
          org_limit_month: 100,
        },
        error: null,
      };
    case "log_ai_usage_call":
      return { data: "embedding-usage-1", error: null };
    case "match_document_chunks":
      return {
        data: [
          {
            chunk_id: "chunk-1",
            document_id: "doc-1",
            document_title: "Convenção",
            content: "Art. 1 - A portaria funciona 24 horas por dia.",
            page_number: 2,
            chunk_index: 0,
            similarity: 0.92,
          },
        ],
        error: null,
      };
    case "finalize_announcement_generation":
      expect(params.p_status).toBeDefined();
      return { data: true, error: null };
    case "create_announcement_draft":
      return {
        data: {
          ok: true,
          announcement_id: "new-announcement-1",
          version_number: 1,
          lock_version: 1,
        },
        error: null,
      };
    case "create_announcement_version":
      return {
        data: {
          ok: true,
          announcement_id: ANNOUNCEMENT,
          version_number: 2,
          lock_version: 3,
        },
        error: null,
      };
    default:
      return { data: null, error: null };
  }
}

function createSupabase(
  options: {
    indexed?: boolean;
    overrides?: Record<string, RpcResult>;
  } = {},
) {
  const calls: Array<{ name: string; params: Record<string, unknown> }> = [];
  const docChain = {
    select: () => docChain,
    eq: () => docChain,
    limit: () => ({
      data: options.indexed ? [{ id: "doc-row-1" }] : [],
      error: null,
    }),
  };

  const supabase = {
    from: vi.fn((table: string) => {
      if (table === "condominium_documents") {
        return docChain;
      }
      throw new Error(`unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      calls.push({ name, params });
      return rpcResponse(name, params, options.overrides);
    }),
  };

  return { supabase, calls };
}

function createProvider(handlers: {
  chat?: () => Promise<{
    content: string;
    model: string;
    usage?: { inputTokens?: number; outputTokens?: number };
  }>;
  embed?: () => Promise<{
    embeddings: number[][];
    model: string;
    usage?: { inputTokens?: number };
  }>;
}): AiProvider {
  return {
    name: "openai",
    embedTexts: vi.fn(
      handlers.embed ??
        (async () => ({ embeddings: [[0.1, 0.2]], model: "text-embedding-3-small" })),
    ),
    generateAnswer: vi.fn(
      handlers.chat ??
        (async () => ({
          content: JSON.stringify({
            title: "Aviso de manutenção",
            subject: "Avisos de manutenção",
            body: "A manutenção ocorrerá conforme programado.",
            gaps: [],
          }),
          model: "gpt-4o-mini",
          usage: { inputTokens: 100, outputTokens: 50 },
        })),
    ),
    transcribeAudio: vi.fn(async () => ({ text: "", model: "gpt-4o-mini-transcribe" })),
  };
}

const baseParams = {
  condominiumId: CONDO,
  condominiumName: "Condomínio Alfa",
  userId: "user-1",
  organizationId: "org-1",
  solicitation: "Avisar sobre manutenção do elevador",
};

const TEST_CONFIG = {
  userHourlyLimit: 10,
  orgMonthlyLimit: 100,
  retrievalTopK: 8,
  minSimilarity: 0.3,
  chatModel: "gpt-4o-mini",
  embeddingModel: "text-embedding-3-small",
  maxOutputTokens: 3000,
};

beforeEach(() => {
  auditMock.mockClear();
});

describe("generateAnnouncement", () => {
  it("retorna AI_NOT_CONFIGURED sem provedor e sem chamar banco", async () => {
    const { supabase } = createSupabase();

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_NOT_CONFIGURED" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("bloqueia antes do provedor quando o limite é atingido e audita sem conteúdo", async () => {
    const { supabase } = createSupabase({
      overrides: {
        reserve_announcement_generation: {
          data: {
            allowed: false,
            scope: "user_hour",
            limit: 10,
            used: 10,
            retry_after_seconds: 120,
          },
          error: null,
        },
      },
    });
    const provider = createProvider({});

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe("AI_USAGE_LIMIT_EXCEEDED");
      expect(outcome.message).toContain("10/10");
    }
    expect(provider.generateAnswer).not.toHaveBeenCalled();
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
        metadata: { feature: "announcement", scope: "user_hour", limit: 10, used: 10 },
      }),
    );
    expect(JSON.stringify(auditMock.mock.calls)).not.toContain(baseParams.solicitation);
  });

  it("gera a partir da solicitação sem documentos indexados (sem embedding/RAG)", async () => {
    const { supabase, calls } = createSupabase({ indexed: false });
    const provider = createProvider({});

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toEqual({
      ok: true,
      announcementId: "new-announcement-1",
      versionNumber: 1,
      lockVersion: 1,
    });
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(calls.some((call) => call.name === "match_document_chunks")).toBe(false);
    const draft = calls.find((call) => call.name === "create_announcement_draft");
    expect(draft?.params).toMatchObject({
      p_condominium_id: CONDO,
      p_sources: [],
      p_gaps: [],
      p_model: "gpt-4o-mini",
      p_input_tokens: 100,
      p_output_tokens: 50,
    });
    const chatInput = vi.mocked(provider.generateAnswer).mock.calls[0]?.[0];
    expect(chatInput?.question).toContain("SOMENTE a partir da solicitação");
    expect(
      calls.find((call) => call.name === "finalize_announcement_generation")?.params,
    ).toMatchObject({
      p_usage_id: "usage-1",
      p_status: "success",
    });
  });

  it("usa RAG opcional quando há documentos indexados e mapeia fontes reais", async () => {
    const { supabase, calls } = createSupabase({ indexed: true });
    const provider = createProvider({
      chat: async () => ({
        content: JSON.stringify({
          title: "Aviso de portaria [1]",
          subject: "Orientações aos moradores",
          body: "A portaria funciona 24 horas por dia [1].",
          gaps: [],
        }),
        model: "gpt-4o-mini",
        usage: { inputTokens: 200, outputTokens: 80 },
      }),
    });

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome.ok).toBe(true);
    expect(provider.embedTexts).toHaveBeenCalledWith([baseParams.solicitation]);
    expect(calls.find((call) => call.name === "log_ai_usage_call")?.params).toMatchObject({
      p_kind: "embedding",
      p_status: "success",
    });
    expect(calls.find((call) => call.name === "match_document_chunks")?.params).toMatchObject({
      p_condominium_id: CONDO,
      p_query_embedding: "[0.1,0.2]",
    });
    const chatInput = vi.mocked(provider.generateAnswer).mock.calls[0]?.[0];
    expect(chatInput?.question).toContain('<trecho n="1" documento="Convenção" pagina="2">');
    const draft = calls.find((call) => call.name === "create_announcement_draft");
    expect(draft?.params.p_sources).toEqual([
      expect.objectContaining({
        index: 1,
        document_id: "doc-1",
        document_title: "Convenção",
        page_number: 2,
      }),
    ]);
  });

  it("trata timeout do provedor sem fallback, sem persistir e registrando falha", async () => {
    const { supabase, calls } = createSupabase({ indexed: false });
    const provider = createProvider({
      chat: async () => {
        throw new AiProviderError("timeout", "provider_timeout");
      },
    });

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_PROVIDER_UNAVAILABLE" });
    expect(calls.some((call) => call.name === "create_announcement_draft")).toBe(false);
    expect(
      calls.find((call) => call.name === "finalize_announcement_generation")?.params,
    ).toMatchObject({
      p_status: "timeout",
      p_error_code: "provider_timeout",
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        metadata: { feature: "announcement", stage: "chat", error_code: "provider_timeout" },
      }),
    );
  });

  it("falha de forma controlada quando o parser rejeita a saída (sem persistir)", async () => {
    const { supabase, calls } = createSupabase({ indexed: false });
    const provider = createProvider({
      chat: async () => ({ content: "texto fora do formato", model: "gpt-4o-mini" }),
    });

    const outcome = await generateAnnouncement({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_PROVIDER_UNAVAILABLE" });
    expect(calls.some((call) => call.name === "create_announcement_draft")).toBe(false);
    expect(
      calls.find((call) => call.name === "finalize_announcement_generation")?.params,
    ).toMatchObject({
      p_status: "error",
      p_error_code: "invalid_response",
    });
  });

  it("retorna CONFLICT ao gerar nova versão com lock divergente sem sobrescrever", async () => {
    const { supabase, calls } = createSupabase({
      indexed: false,
      overrides: {
        create_announcement_version: {
          data: {
            ok: false,
            reason: "conflict",
            current_lock_version: 4,
            updated_at: "2026-12-30T00:00:00Z",
          },
          error: null,
        },
      },
    });
    const provider = createProvider({});

    const outcome = await generateAnnouncement({
      ...baseParams,
      announcementId: ANNOUNCEMENT,
      expectedLockVersion: 3,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({
      ok: false,
      code: "CONFLICT",
      currentLockVersion: 4,
    });
    expect(
      calls.find((call) => call.name === "finalize_announcement_generation")?.params,
    ).toMatchObject({
      p_status: "success",
    });
  });
});

describe("mutações de comunicado", () => {
  it("salva rascunho e trata conflito", async () => {
    const ok = createSupabase({
      overrides: {
        update_announcement_draft: {
          data: { ok: true, lock_version: 2, version_number: 1 },
          error: null,
        },
      },
    });

    const saved = await updateAnnouncementDraft(ok.supabase as never, {
      announcementId: ANNOUNCEMENT,
      condominiumId: CONDO,
      expectedLockVersion: 1,
      title: "Título",
      subject: "Assunto",
      body: "Corpo",
    });
    expect(saved).toMatchObject({ ok: true, lockVersion: 2, versionNumber: 1 });

    const conflict = createSupabase({
      overrides: {
        update_announcement_draft: {
          data: { ok: false, reason: "conflict", current_lock_version: 5 },
          error: null,
        },
      },
    });

    const conflicted = await updateAnnouncementDraft(conflict.supabase as never, {
      announcementId: ANNOUNCEMENT,
      condominiumId: CONDO,
      expectedLockVersion: 1,
      title: "Título",
      subject: "Assunto",
      body: "Corpo",
    });
    expect(conflicted).toMatchObject({ ok: false, code: "CONFLICT", currentLockVersion: 5 });
  });

  it("aprova e trata acesso negado/inexistente de forma genérica", async () => {
    const approved = createSupabase({
      overrides: {
        approve_announcement: {
          data: { ok: true, lock_version: 3, status: "approved" },
          error: null,
        },
      },
    });

    const result = await approveAnnouncementRecord(approved.supabase as never, {
      announcementId: ANNOUNCEMENT,
      condominiumId: CONDO,
      expectedLockVersion: 2,
    });
    expect(result).toMatchObject({ ok: true, lockVersion: 3 });

    const forbidden = createSupabase({
      overrides: {
        approve_announcement: { data: null, error: { code: "42501", message: "forbidden" } },
      },
    });
    const denied = await approveAnnouncementRecord(forbidden.supabase as never, {
      announcementId: ANNOUNCEMENT,
      condominiumId: CONDO,
      expectedLockVersion: 2,
    });
    expect(denied).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("exclui comunicado e retorna sucesso genérico", async () => {
    const { supabase } = createSupabase({
      overrides: { delete_announcement: { data: true, error: null } },
    });

    const result = await deleteAnnouncementRecord(supabase as never, {
      announcementId: ANNOUNCEMENT,
      condominiumId: CONDO,
    });
    expect(result).toMatchObject({ ok: true });
  });
});

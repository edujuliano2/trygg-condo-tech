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
  approveMinuteRecord,
  deleteMinuteRecord,
  generateMinute,
  startMinuteRevision,
  updateMinuteDraft,
} from "@/server/minutes/service";
import { AUDIT_ACTIONS } from "@/server/audit/events";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

const SECTIONS = {
  header: "Ata da AGO de 30/12/2026.",
  participants: ["Ana Silva — Síndica"],
  agenda: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado.",
  decisions: ["Aprovar o orçamento."],
  closing: "Reunião encerrada.",
};

const MEETING = {
  meetingType: "ago" as const,
  meetingTypeOther: null,
  meetingDate: "2026-12-30",
  meetingTime: "19:00",
  location: "Salão de festas",
  participants: [{ name: "Ana Silva", role: "Síndica" }],
  agendaItems: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado.",
  notes: "Reunião realizada no salão.",
};

type RpcResult = { data: unknown; error: unknown };

function rpcResponse(name: string, overrides: Record<string, RpcResult> = {}): RpcResult {
  if (overrides[name]) {
    return overrides[name];
  }

  switch (name) {
    case "reserve_meeting_minute_generation":
      return {
        data: {
          allowed: true,
          usage_id: "usage-1",
          user_used_hour: 1,
          user_limit_hour: 5,
          org_used_month: 1,
          org_limit_month: 50,
        },
        error: null,
      };
    case "finalize_meeting_minute_generation":
      return { data: true, error: null };
    case "create_meeting_minute_draft":
      return {
        data: {
          ok: true,
          minute_id: "new-minute-1",
          version_number: 1,
          lock_version: 1,
        },
        error: null,
      };
    case "create_meeting_minute_version":
      return {
        data: {
          ok: true,
          minute_id: MINUTE,
          version_number: 2,
          lock_version: 3,
        },
        error: null,
      };
    default:
      return { data: null, error: null };
  }
}

function createSupabase(options: { overrides?: Record<string, RpcResult> } = {}) {
  const calls: Array<{ name: string; params: Record<string, unknown> }> = [];
  const supabase = {
    from: vi.fn((table: string) => {
      throw new Error(`unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      calls.push({ name, params });
      return rpcResponse(name, options.overrides);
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
}): AiProvider {
  return {
    name: "openai",
    embedTexts: vi.fn(async () => {
      throw new Error("embedding_not_allowed");
    }),
    generateAnswer: vi.fn(
      handlers.chat ??
        (async () => ({
          content: JSON.stringify({
            title: "Ata da AGO de 30/12/2026",
            body: "Ata da reunião...",
            sections: SECTIONS,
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
  meeting: MEETING,
};

const TEST_CONFIG = {
  userHourlyLimit: 5,
  orgMonthlyLimit: 50,
  chatModel: "gpt-4o-mini",
  maxOutputTokens: 6000,
  maxPromptChars: 32000,
};

beforeEach(() => {
  auditMock.mockClear();
});

describe("generateMinute", () => {
  it("retorna AI_NOT_CONFIGURED sem provedor e sem chamar banco", async () => {
    const { supabase } = createSupabase();

    const outcome = await generateMinute({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_NOT_CONFIGURED" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("bloqueia entrada acima do teto de contexto antes do provedor e sem consumir limite", async () => {
    const { supabase } = createSupabase();
    const provider = createProvider({});

    const outcome = await generateMinute({
      ...baseParams,
      meeting: {
        ...MEETING,
        participants: Array.from({ length: 100 }, (_, index) => ({
          name: `Participante ${index} ${"a".repeat(110)}`,
          role: "b".repeat(80),
        })),
        agendaItems: Array.from({ length: 50 }, (_, index) => `Pauta ${index} ${"c".repeat(190)}`),
        deliberations: "d".repeat(8000),
        notes: "e".repeat(8000),
      },
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "VALIDATION_ERROR" });
    expect(provider.generateAnswer).not.toHaveBeenCalled();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("bloqueia antes do provedor quando o limite é atingido e audita sem conteúdo", async () => {
    const { supabase } = createSupabase({
      overrides: {
        reserve_meeting_minute_generation: {
          data: {
            allowed: false,
            scope: "user_hour",
            limit: 5,
            used: 5,
            retry_after_seconds: 120,
          },
          error: null,
        },
      },
    });
    const provider = createProvider({});

    const outcome = await generateMinute({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe("AI_USAGE_LIMIT_EXCEEDED");
      expect(outcome.message).toContain("5/5");
    }
    expect(provider.generateAnswer).not.toHaveBeenCalled();
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
        metadata: { feature: "meeting_minute", scope: "user_hour", limit: 5, used: 5 },
      }),
    );
    const serialized = JSON.stringify(auditMock.mock.calls);
    expect(serialized).not.toContain("Orçamento aprovado");
    expect(serialized).not.toContain("Ana Silva");
    expect(serialized).not.toContain("Salão de festas");
  });

  it("gera ata sem RAG/documentos e persiste rascunho/versão com consumo sem conteúdo", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({});

    const outcome = await generateMinute({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toEqual({
      ok: true,
      minuteId: "new-minute-1",
      versionNumber: 1,
      lockVersion: 1,
    });
    expect(supabase.from).not.toHaveBeenCalled();
    expect(provider.embedTexts).not.toHaveBeenCalled();
    expect(calls.some((call) => call.name === "match_document_chunks")).toBe(false);
    expect(calls.some((call) => call.name === "log_ai_usage_call")).toBe(false);

    const draft = calls.find((call) => call.name === "create_meeting_minute_draft");
    expect(draft?.params).toMatchObject({
      p_condominium_id: CONDO,
      p_title: "Ata da AGO de 30/12/2026",
      p_body: "Ata da reunião...",
      p_meeting_type: "ago",
      p_meeting_type_other: null,
      p_meeting_date: "2026-12-30",
      p_meeting_time: "19:00",
      p_location: "Salão de festas",
      p_participants: MEETING.participants,
      p_agenda_items: MEETING.agendaItems,
      p_deliberations: MEETING.deliberations,
      p_notes: MEETING.notes,
      p_sections: SECTIONS,
      p_gaps: [],
      p_flags: {},
      p_provider: "openai",
      p_model: "gpt-4o-mini",
      p_input_tokens: 100,
      p_output_tokens: 50,
    });

    const chatInput = vi.mocked(provider.generateAnswer).mock.calls[0]?.[0];
    expect(chatInput?.question).toContain("Gere a ata SOMENTE a partir das informações fornecidas");
    expect(chatInput?.question).toContain("Ana Silva — Síndica");
    expect(chatInput?.maxOutputTokens).toBe(6000);
    expect(
      calls.find((call) => call.name === "finalize_meeting_minute_generation")?.params,
    ).toMatchObject({
      p_usage_id: "usage-1",
      p_status: "success",
    });
  });

  it("trata timeout do provedor sem fallback, sem persistir e registrando falha", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({
      chat: async () => {
        throw new AiProviderError("timeout", "provider_timeout");
      },
    });

    const outcome = await generateMinute({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_PROVIDER_UNAVAILABLE" });
    expect(calls.some((call) => call.name === "create_meeting_minute_draft")).toBe(false);
    expect(
      calls.find((call) => call.name === "finalize_meeting_minute_generation")?.params,
    ).toMatchObject({
      p_status: "timeout",
      p_error_code: "provider_timeout",
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        metadata: { feature: "meeting_minute", stage: "chat", error_code: "provider_timeout" },
      }),
    );
  });

  it("falha de forma controlada quando o parser rejeita a saída (sem persistir rascunho)", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({
      chat: async () => ({ content: "texto fora do formato", model: "gpt-4o-mini" }),
    });

    const outcome = await generateMinute({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "AI_PROVIDER_UNAVAILABLE" });
    expect(calls.some((call) => call.name === "create_meeting_minute_draft")).toBe(false);
    expect(
      calls.find((call) => call.name === "finalize_meeting_minute_generation")?.params,
    ).toMatchObject({
      p_status: "error",
      p_error_code: "invalid_response",
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        metadata: { feature: "meeting_minute", stage: "parse", error_code: "invalid_json" },
      }),
    );
  });

  it("retorna CONFLICT ao gerar nova versão com lock divergente sem sobrescrever", async () => {
    const { supabase, calls } = createSupabase({
      overrides: {
        create_meeting_minute_version: {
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

    const outcome = await generateMinute({
      ...baseParams,
      minuteId: MINUTE,
      expectedLockVersion: 3,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, code: "CONFLICT", currentLockVersion: 4 });
    expect(
      calls.find((call) => call.name === "finalize_meeting_minute_generation")?.params,
    ).toMatchObject({ p_status: "success" });
  });
});

describe("mutações de ata", () => {
  it("salva rascunho e trata conflito", async () => {
    const ok = createSupabase({
      overrides: {
        update_meeting_minute_draft: {
          data: { ok: true, lock_version: 2, version_number: 1 },
          error: null,
        },
      },
    });

    const saved = await updateMinuteDraft(ok.supabase as never, {
      minuteId: MINUTE,
      condominiumId: CONDO,
      expectedLockVersion: 1,
      title: "Título",
      body: "Corpo",
    });
    expect(saved).toMatchObject({ ok: true, lockVersion: 2, versionNumber: 1 });

    const conflict = createSupabase({
      overrides: {
        update_meeting_minute_draft: {
          data: { ok: false, reason: "conflict", current_lock_version: 5 },
          error: null,
        },
      },
    });

    const conflicted = await updateMinuteDraft(conflict.supabase as never, {
      minuteId: MINUTE,
      condominiumId: CONDO,
      expectedLockVersion: 1,
      title: "Título",
      body: "Corpo",
    });
    expect(conflicted).toMatchObject({ ok: false, code: "CONFLICT", currentLockVersion: 5 });
  });

  it("aprova, cria revisão e trata acesso negado de forma genérica", async () => {
    const approved = createSupabase({
      overrides: {
        approve_meeting_minute: {
          data: { ok: true, lock_version: 3, status: "approved" },
          error: null,
        },
      },
    });

    const result = await approveMinuteRecord(approved.supabase as never, {
      minuteId: MINUTE,
      condominiumId: CONDO,
      expectedLockVersion: 2,
    });
    expect(result).toMatchObject({ ok: true, lockVersion: 3 });

    const revision = createSupabase({
      overrides: {
        start_meeting_minute_revision: {
          data: { ok: true, lock_version: 4, version_number: 2 },
          error: null,
        },
      },
    });
    expect(
      await startMinuteRevision(revision.supabase as never, {
        minuteId: MINUTE,
        condominiumId: CONDO,
        expectedLockVersion: 3,
      }),
    ).toMatchObject({ ok: true, lockVersion: 4, versionNumber: 2 });

    const forbidden = createSupabase({
      overrides: {
        approve_meeting_minute: { data: null, error: { code: "42501", message: "forbidden" } },
      },
    });
    const denied = await approveMinuteRecord(forbidden.supabase as never, {
      minuteId: MINUTE,
      condominiumId: CONDO,
      expectedLockVersion: 2,
    });
    expect(denied).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("exclui ata e retorna sucesso genérico", async () => {
    const { supabase } = createSupabase({
      overrides: { delete_meeting_minute: { data: true, error: null } },
    });

    const result = await deleteMinuteRecord(supabase as never, {
      minuteId: MINUTE,
      condominiumId: CONDO,
    });
    expect(result).toMatchObject({ ok: true });
  });
});

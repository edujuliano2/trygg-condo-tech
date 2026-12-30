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
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { transcribeAudio, TRANSCRIPTION_MESSAGES } from "@/server/transcription/service";

const CONDO = "11111111-1111-4111-8111-111111111111";

const TEST_CONFIG = {
  configured: true,
  model: "gpt-4o-mini-transcribe",
  userHourlyLimit: 20,
  orgMonthlyMinutes: 300,
  timeoutMs: 45000,
};

type RpcResult = { data: unknown; error: unknown };

function createSupabase(overrides: Record<string, RpcResult> = {}) {
  const calls: Array<{ name: string; params: Record<string, unknown> }> = [];
  const defaults: Record<string, RpcResult> = {
    reserve_transcription: {
      data: {
        allowed: true,
        usage_id: "usage-1",
        user_used_hour: 1,
        user_limit_hour: 20,
        org_used_minutes: 1,
        org_limit_minutes: 300,
      },
      error: null,
    },
    finalize_transcription: { data: true, error: null },
  };
  const supabase = {
    from: vi.fn((table: string) => {
      throw new Error(`unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      calls.push({ name, params });
      return overrides[name] ?? defaults[name] ?? { data: null, error: null };
    }),
  };
  return { supabase, calls };
}

function createProvider(handlers: {
  transcribe?: () => Promise<{
    text: string;
    model: string;
    usage?: {
      inputTokens?: number;
      outputTokens?: number;
      audioTokens?: number;
      audioSeconds?: number;
    };
  }>;
}): AiProvider {
  return {
    name: "openai",
    embedTexts: vi.fn(),
    generateAnswer: vi.fn(),
    transcribeAudio: vi.fn(
      handlers.transcribe ??
        (async () => ({
          text: "  Bom dia, condôminos.  ",
          model: "gpt-4o-mini-transcribe",
          usage: { inputTokens: 120, outputTokens: 25, audioTokens: 100 },
        })),
    ),
  };
}

const baseParams = {
  condominiumId: CONDO,
  userId: "user-1",
  organizationId: "org-1",
  audio: new Uint8Array(2048),
  mimeType: "audio/webm;codecs=opus",
  durationMs: 12000,
};

beforeEach(() => {
  auditMock.mockClear();
});

describe("transcribeAudio", () => {
  it("retorna AI_NOT_CONFIGURED sem provider e sem chamar banco", async () => {
    const { supabase } = createSupabase();
    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { config: { ...TEST_CONFIG, configured: false } },
    });
    expect(outcome).toMatchObject({ ok: false, status: 503, code: "AI_NOT_CONFIGURED" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("valida duração e MIME antes de reservar", async () => {
    const { supabase } = createSupabase();
    const provider = createProvider({});

    const invalidDuration = await transcribeAudio({
      ...baseParams,
      durationMs: 300,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });
    expect(invalidDuration).toMatchObject({ ok: false, status: 400, code: "VALIDATION_ERROR" });

    const invalidMime = await transcribeAudio({
      ...baseParams,
      mimeType: "text/plain",
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });
    expect(invalidMime).toMatchObject({ ok: false, status: 415, code: "UNSUPPORTED_MEDIA_TYPE" });
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(provider.transcribeAudio).not.toHaveBeenCalled();
  });

  it("bloqueia pelo limite de transcrições/hora e audita sem conteúdo", async () => {
    const { supabase } = createSupabase({
      reserve_transcription: {
        data: {
          allowed: false,
          scope: "user_hour",
          limit: 20,
          used: 20,
          retry_after_seconds: 120,
        },
        error: null,
      },
    });
    const provider = createProvider({});

    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({
      ok: false,
      status: 429,
      code: "AI_USAGE_LIMIT_EXCEEDED",
    });
    if (!outcome.ok) {
      expect(outcome.message).toContain("20/20");
    }
    expect(provider.transcribeAudio).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
        metadata: { feature: "transcription", scope: "user_hour", limit: 20, used: 20 },
      }),
    );
    expect(JSON.stringify(auditMock.mock.calls)).not.toContain("Bom dia");
  });

  it("bloqueia pelo limite de minutos/mês da organização", async () => {
    const { supabase } = createSupabase({
      reserve_transcription: {
        data: {
          allowed: false,
          scope: "org_month",
          limit: 300,
          used: 289,
          retry_after_seconds: null,
        },
        error: null,
      },
    });
    const provider = createProvider({});

    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, status: 429, code: "AI_USAGE_LIMIT_EXCEEDED" });
    if (!outcome.ok) {
      expect(outcome.message).toContain("289/300");
    }
    expect(provider.transcribeAudio).not.toHaveBeenCalled();
  });

  it("transcreve em memória, finaliza consumo com tokens/duração e retorna apenas o texto", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({
      transcribe: async () => ({
        text: "  Bom dia, condôminos.  ",
        model: "gpt-4o-mini-transcribe",
        usage: { inputTokens: 120, outputTokens: 25, audioTokens: 100, audioSeconds: 12.5 },
      }),
    });

    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toEqual({ ok: true, text: "Bom dia, condôminos." });
    expect(provider.transcribeAudio).toHaveBeenCalledWith({
      audio: baseParams.audio,
      filename: "audio.webm",
      mimeType: "audio/webm",
      language: "pt",
    });
    expect(calls.find((call) => call.name === "reserve_transcription")?.params).toMatchObject({
      p_condominium_id: CONDO,
      p_audio_duration_ms: 12000,
      p_user_hour_limit: 20,
      p_org_month_minutes: 300,
    });
    expect(calls.find((call) => call.name === "finalize_transcription")?.params).toMatchObject({
      p_usage_id: "usage-1",
      p_status: "success",
      p_provider: "openai",
      p_model: "gpt-4o-mini-transcribe",
      p_input_tokens: 120,
      p_output_tokens: 25,
      p_duration_ms: 12500,
    });
    expect(supabase.from).not.toHaveBeenCalled();
    expect(auditMock).not.toHaveBeenCalled();
    expect(JSON.stringify(calls)).not.toContain("Bom dia");
  });

  it("trata transcrição vazia com 422, finaliza erro e audita sem conteúdo", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({
      transcribe: async () => ({
        text: "   ",
        model: "gpt-4o-mini-transcribe",
        usage: { inputTokens: 10, outputTokens: 0 },
      }),
    });

    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({
      ok: false,
      status: 422,
      code: "EMPTY_TRANSCRIPTION",
      message: TRANSCRIPTION_MESSAGES.EMPTY_TRANSCRIPTION,
    });
    expect(calls.find((call) => call.name === "finalize_transcription")?.params).toMatchObject({
      p_status: "error",
      p_error_code: "empty_transcription",
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        metadata: {
          feature: "transcription",
          stage: "response",
          error_code: "empty_transcription",
        },
      }),
    );
    expect(JSON.stringify(auditMock.mock.calls)).not.toContain("Bom dia");
  });

  it("trata timeout do provedor sem fallback e finaliza uso como timeout", async () => {
    const { supabase, calls } = createSupabase();
    const provider = createProvider({
      transcribe: async () => {
        throw new AiProviderError("timeout", "provider_timeout");
      },
    });

    const outcome = await transcribeAudio({
      ...baseParams,
      supabase: supabase as never,
      dependencies: { provider, config: TEST_CONFIG },
    });

    expect(outcome).toMatchObject({ ok: false, status: 503, code: "AI_PROVIDER_UNAVAILABLE" });
    expect(provider.transcribeAudio).toHaveBeenCalledTimes(1);
    expect(calls.find((call) => call.name === "finalize_transcription")?.params).toMatchObject({
      p_status: "timeout",
      p_error_code: "provider_timeout",
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
        metadata: { feature: "transcription", stage: "provider", error_code: "provider_timeout" },
      }),
    );
  });
});

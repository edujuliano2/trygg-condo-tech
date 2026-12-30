import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerEnvMock } = vi.hoisted(() => ({ getServerEnvMock: vi.fn() }));

vi.mock("@/lib/env", () => ({
  getServerEnv: getServerEnvMock,
}));

import {
  AI_DEFAULT_CHAT_MODEL,
  AI_DEFAULT_EMBEDDING_MODEL,
  AI_DEFAULT_MIN_SIMILARITY,
  AI_DEFAULT_ORG_MONTHLY_LIMIT,
  AI_DEFAULT_RETRIEVAL_TOP_K,
  AI_DEFAULT_USER_HOURLY_LIMIT,
  AI_EMBEDDING_DIMENSIONS,
  AI_DEFAULT_TRANSCRIBE_MODEL,
  AI_TRANSCRIPTION_TIMEOUT_MS,
  MINUTE_CHAT_MAX_OUTPUT_TOKENS,
  MINUTE_DEFAULT_ORG_MONTHLY_LIMIT,
  MINUTE_DEFAULT_USER_HOURLY_LIMIT,
  MINUTE_MAX_PROMPT_CHARS,
  TRANSCRIPTION_DEFAULT_ORG_MONTHLY_MINUTES,
  TRANSCRIPTION_DEFAULT_USER_HOURLY_LIMIT,
  getAiConfig,
  getMinuteAiConfig,
  getTranscriptionAiConfig,
} from "@/lib/ai/config";

beforeEach(() => {
  getServerEnvMock.mockReset();
});

describe("getAiConfig", () => {
  it("usa defaults aprovados quando as variáveis opcionais estão ausentes", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_API_KEY: undefined,
      OPENAI_CHAT_MODEL: undefined,
      OPENAI_EMBEDDING_MODEL: undefined,
      AI_USER_HOURLY_LIMIT: undefined,
      AI_ORG_MONTHLY_LIMIT: undefined,
      AI_RETRIEVAL_TOP_K: undefined,
      AI_RETRIEVAL_MIN_SIMILARITY: undefined,
    });

    const config = getAiConfig();

    expect(config.configured).toBe(false);
    expect(config.chatModel).toBe(AI_DEFAULT_CHAT_MODEL);
    expect(config.chatModel).toBe("gpt-4o-mini");
    expect(config.embeddingModel).toBe(AI_DEFAULT_EMBEDDING_MODEL);
    expect(config.embeddingModel).toBe("text-embedding-3-small");
    expect(config.userHourlyLimit).toBe(AI_DEFAULT_USER_HOURLY_LIMIT);
    expect(config.userHourlyLimit).toBe(20);
    expect(config.orgMonthlyLimit).toBe(AI_DEFAULT_ORG_MONTHLY_LIMIT);
    expect(config.orgMonthlyLimit).toBe(300);
    expect(config.retrievalTopK).toBe(AI_DEFAULT_RETRIEVAL_TOP_K);
    expect(config.retrievalTopK).toBe(8);
    expect(config.minSimilarity).toBe(AI_DEFAULT_MIN_SIMILARITY);
    expect(config.minSimilarity).toBe(0.3);
    expect(AI_EMBEDDING_DIMENSIONS).toBe(1536);
  });

  it("marca configured=true quando OPENAI_API_KEY está presente e respeita overrides", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_API_KEY: "test-key-placeholder",
      OPENAI_CHAT_MODEL: "gpt-4o-mini",
      OPENAI_EMBEDDING_MODEL: "text-embedding-3-small",
      AI_USER_HOURLY_LIMIT: 5,
      AI_ORG_MONTHLY_LIMIT: 50,
      AI_RETRIEVAL_TOP_K: 4,
      AI_RETRIEVAL_MIN_SIMILARITY: 0.5,
    });

    const config = getAiConfig();

    expect(config.configured).toBe(true);
    expect(config.userHourlyLimit).toBe(5);
    expect(config.orgMonthlyLimit).toBe(50);
    expect(config.retrievalTopK).toBe(4);
    expect(config.minSimilarity).toBe(0.5);
  });
});

describe("getMinuteAiConfig", () => {
  it("usa defaults aprovados de atas (5/h/usuário, 50/mês/org, 6.000 tokens, teto de prompt)", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_CHAT_MODEL: undefined,
      MINUTE_USER_HOURLY_LIMIT: undefined,
      MINUTE_ORG_MONTHLY_LIMIT: undefined,
    });

    const config = getMinuteAiConfig();

    expect(config.userHourlyLimit).toBe(MINUTE_DEFAULT_USER_HOURLY_LIMIT);
    expect(config.userHourlyLimit).toBe(5);
    expect(config.orgMonthlyLimit).toBe(MINUTE_DEFAULT_ORG_MONTHLY_LIMIT);
    expect(config.orgMonthlyLimit).toBe(50);
    expect(config.chatModel).toBe("gpt-4o-mini");
    expect(config.maxOutputTokens).toBe(MINUTE_CHAT_MAX_OUTPUT_TOKENS);
    expect(config.maxOutputTokens).toBe(6000);
    expect(config.maxPromptChars).toBe(MINUTE_MAX_PROMPT_CHARS);
  });

  it("respeita overrides de limites e modelo", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_CHAT_MODEL: "gpt-4o-mini",
      MINUTE_USER_HOURLY_LIMIT: 3,
      MINUTE_ORG_MONTHLY_LIMIT: 30,
    });

    const config = getMinuteAiConfig();

    expect(config.userHourlyLimit).toBe(3);
    expect(config.orgMonthlyLimit).toBe(30);
  });
});

describe("getTranscriptionAiConfig", () => {
  it("usa defaults aprovados de transcrição (gpt-4o-mini-transcribe, 20/h/usuário, 300 min/mês/org, 45s)", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_API_KEY: undefined,
      OPENAI_TRANSCRIBE_MODEL: undefined,
      TRANSCRIPTION_USER_HOURLY_LIMIT: undefined,
      TRANSCRIPTION_ORG_MONTHLY_MINUTES: undefined,
    });

    const config = getTranscriptionAiConfig();

    expect(config.configured).toBe(false);
    expect(config.model).toBe(AI_DEFAULT_TRANSCRIBE_MODEL);
    expect(config.model).toBe("gpt-4o-mini-transcribe");
    expect(config.userHourlyLimit).toBe(TRANSCRIPTION_DEFAULT_USER_HOURLY_LIMIT);
    expect(config.userHourlyLimit).toBe(20);
    expect(config.orgMonthlyMinutes).toBe(TRANSCRIPTION_DEFAULT_ORG_MONTHLY_MINUTES);
    expect(config.orgMonthlyMinutes).toBe(300);
    expect(config.timeoutMs).toBe(AI_TRANSCRIPTION_TIMEOUT_MS);
    expect(config.timeoutMs).toBe(45_000);
  });

  it("respeita overrides de modelo/limites e marca configured com OPENAI_API_KEY", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_API_KEY: "test-key-placeholder",
      OPENAI_TRANSCRIBE_MODEL: "whisper-1",
      TRANSCRIPTION_USER_HOURLY_LIMIT: 10,
      TRANSCRIPTION_ORG_MONTHLY_MINUTES: 120,
    });

    const config = getTranscriptionAiConfig();

    expect(config.configured).toBe(true);
    expect(config.model).toBe("whisper-1");
    expect(config.userHourlyLimit).toBe(10);
    expect(config.orgMonthlyMinutes).toBe(120);
  });
});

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
  getAiConfig,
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

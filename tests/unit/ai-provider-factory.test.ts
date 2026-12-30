import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerEnvMock, createOpenAiProviderMock } = vi.hoisted(() => ({
  getServerEnvMock: vi.fn(),
  createOpenAiProviderMock: vi.fn(),
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: getServerEnvMock,
}));

vi.mock("@/server/ai/provider/openai", () => ({
  createOpenAiProvider: createOpenAiProviderMock,
}));

import { getAiProvider, isAiConfigured } from "@/server/ai/provider";

beforeEach(() => {
  getServerEnvMock.mockReset();
  createOpenAiProviderMock.mockReset();
});

describe("fábrica do provedor de IA", () => {
  it("lança AI_NOT_CONFIGURED quando OPENAI_API_KEY está ausente (sem chamar provedor)", () => {
    getServerEnvMock.mockReturnValue({});

    expect(isAiConfigured()).toBe(false);
    expect(() => getAiProvider()).toThrowError(
      expect.objectContaining({ code: "AI_NOT_CONFIGURED" }),
    );
    expect(createOpenAiProviderMock).not.toHaveBeenCalled();
  });

  it("cria provider OpenAI com modelo de chat/embedding configurados", () => {
    getServerEnvMock.mockReturnValue({
      OPENAI_API_KEY: "test-key-placeholder",
      OPENAI_CHAT_MODEL: "gpt-4o-mini",
      OPENAI_EMBEDDING_MODEL: "text-embedding-3-small",
    });
    createOpenAiProviderMock.mockReturnValue({ name: "openai" });

    expect(isAiConfigured()).toBe(true);
    const provider = getAiProvider();

    expect(createOpenAiProviderMock).toHaveBeenCalledWith({
      apiKey: "test-key-placeholder",
      chatModel: "gpt-4o-mini",
      embeddingModel: "text-embedding-3-small",
      transcribeModel: "gpt-4o-mini-transcribe",
    });
    expect(provider.name).toBe("openai");
  });
});

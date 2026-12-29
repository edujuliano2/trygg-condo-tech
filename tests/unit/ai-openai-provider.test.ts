import { beforeEach, describe, expect, it, vi } from "vitest";

const { embeddingsCreateMock, chatCreateMock, openAiConstructorMock } = vi.hoisted(() => ({
  embeddingsCreateMock: vi.fn(),
  chatCreateMock: vi.fn(),
  openAiConstructorMock: vi.fn(),
}));

vi.mock("openai", () => {
  class OpenAiMock {
    embeddings = { create: embeddingsCreateMock };
    chat = { completions: { create: chatCreateMock } };

    constructor(options: unknown) {
      openAiConstructorMock(options);
    }
  }

  return { default: OpenAiMock };
});

vi.mock("@/lib/ai/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/config")>();
  return {
    ...actual,
    AI_MAX_RETRIES: 1,
    AI_RETRY_DELAY_MS: 0,
  };
});

import { createOpenAiProvider } from "@/server/ai/provider/openai";
import { AiProviderError } from "@/server/ai/provider/types";

function makeVector(fill = 0.1): number[] {
  return Array.from({ length: 1536 }, () => fill);
}

const providerOptions = {
  apiKey: "test-key-placeholder",
  chatModel: "gpt-4o-mini",
  embeddingModel: "text-embedding-3-small",
};

beforeEach(() => {
  embeddingsCreateMock.mockReset();
  chatCreateMock.mockReset();
  openAiConstructorMock.mockReset();
});

describe("createOpenAiProvider", () => {
  it("retorna provider com nome openai e não expõe a chave fora do construtor", () => {
    const provider = createOpenAiProvider(providerOptions);
    expect(provider.name).toBe("openai");
    expect(openAiConstructorMock).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: "test-key-placeholder", maxRetries: 0 }),
    );
  });

  it("gera embeddings na ordem dos índices e reporta tokens", async () => {
    embeddingsCreateMock.mockResolvedValue({
      model: "text-embedding-3-small",
      data: [
        { index: 1, embedding: makeVector(0.2) },
        { index: 0, embedding: makeVector(0.1) },
      ],
      usage: { prompt_tokens: 42 },
    });

    const provider = createOpenAiProvider(providerOptions);
    const result = await provider.embedTexts(["primeiro", "segundo"]);

    expect(embeddingsCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "text-embedding-3-small",
        input: ["primeiro", "segundo"],
        dimensions: 1536,
      }),
      expect.objectContaining({ timeout: 10000, maxRetries: 0 }),
    );
    expect(result.embeddings).toHaveLength(2);
    expect(result.embeddings[0]?.[0]).toBe(0.1);
    expect(result.embeddings[1]?.[0]).toBe(0.2);
    expect(result.usage?.inputTokens).toBe(42);
  });

  it("valida dimensão do embedding e lança invalid_response", async () => {
    embeddingsCreateMock.mockResolvedValue({
      model: "text-embedding-3-small",
      data: [{ index: 0, embedding: [0.1, 0.2] }],
      usage: { prompt_tokens: 4 },
    });

    const provider = createOpenAiProvider(providerOptions);

    await expect(provider.embedTexts(["x"])).rejects.toMatchObject({
      name: "AiProviderError",
      kind: "invalid_response",
      code: "provider_invalid_embedding_response",
    });
  });

  it("faz 1 retry em 429 e retorna sucesso na segunda tentativa", async () => {
    embeddingsCreateMock
      .mockRejectedValueOnce(
        Object.assign(new Error("rate limit"), { status: 429, name: "RateLimitError" }),
      )
      .mockResolvedValueOnce({
        model: "text-embedding-3-small",
        data: [{ index: 0, embedding: makeVector(0.3) }],
        usage: { prompt_tokens: 5 },
      });

    const provider = createOpenAiProvider(providerOptions);
    const result = await provider.embedTexts(["x"]);

    expect(embeddingsCreateMock).toHaveBeenCalledTimes(2);
    expect(result.embeddings[0]?.[0]).toBe(0.3);
  });

  it("não faz retry em erro 401 e classifica como provider_error", async () => {
    embeddingsCreateMock.mockRejectedValue(
      Object.assign(new Error("unauthorized"), { status: 401, name: "AuthenticationError" }),
    );

    const provider = createOpenAiProvider(providerOptions);

    await expect(provider.embedTexts(["x"])).rejects.toMatchObject({
      kind: "provider_error",
      code: "provider_auth_failed",
      status: 401,
    });
    expect(embeddingsCreateMock).toHaveBeenCalledTimes(1);
  });

  it("classifica timeout e esgota 1 retry", async () => {
    embeddingsCreateMock.mockRejectedValue(
      Object.assign(new Error("request timed out"), { name: "APIConnectionTimeoutError" }),
    );

    const provider = createOpenAiProvider(providerOptions);

    await expect(provider.embedTexts(["x"])).rejects.toMatchObject({
      kind: "timeout",
      code: "provider_timeout",
    });
    expect(embeddingsCreateMock).toHaveBeenCalledTimes(2);
  });

  it("gera resposta de chat com system + histórico + pergunta e retorna tokens", async () => {
    chatCreateMock.mockResolvedValue({
      model: "gpt-4o-mini",
      choices: [{ message: { content: "  Resposta fundamentada [1].  " } }],
      usage: { prompt_tokens: 120, completion_tokens: 30 },
    });

    const provider = createOpenAiProvider(providerOptions);
    const result = await provider.generateAnswer({
      system: "Instruções do sistema",
      history: [
        { role: "user", content: "Pergunta anterior" },
        { role: "assistant", content: "Resposta anterior" },
      ],
      question: "Pergunta atual",
    });

    expect(chatCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-4o-mini",
        temperature: 0.2,
        max_completion_tokens: 900,
        messages: [
          { role: "system", content: "Instruções do sistema" },
          { role: "user", content: "Pergunta anterior" },
          { role: "assistant", content: "Resposta anterior" },
          { role: "user", content: "Pergunta atual" },
        ],
      }),
      expect.objectContaining({ timeout: 25000, maxRetries: 0 }),
    );
    expect(result.content).toBe("Resposta fundamentada [1].");
    expect(result.model).toBe("gpt-4o-mini");
    expect(result.usage).toEqual({ inputTokens: 120, outputTokens: 30 });
  });

  it("lança invalid_response quando o chat não retorna conteúdo", async () => {
    chatCreateMock.mockResolvedValue({
      model: "gpt-4o-mini",
      choices: [{ message: { content: "   " } }],
      usage: { prompt_tokens: 10, completion_tokens: 0 },
    });

    const provider = createOpenAiProvider(providerOptions);

    const error = await provider
      .generateAnswer({ system: "s", history: [], question: "q" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AiProviderError);
    expect((error as AiProviderError).kind).toBe("invalid_response");
  });
});

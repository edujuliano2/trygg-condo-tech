import "server-only";

import OpenAI from "openai";

import {
  AI_CHAT_MAX_OUTPUT_TOKENS,
  AI_CHAT_TEMPERATURE,
  AI_CHAT_TIMEOUT_MS,
  AI_DEFAULT_TRANSCRIBE_MODEL,
  AI_EMBEDDING_DIMENSIONS,
  AI_EMBEDDING_TIMEOUT_MS,
  AI_MAX_RETRIES,
  AI_RETRY_DELAY_MS,
  AI_TRANSCRIPTION_TIMEOUT_MS,
} from "@/lib/ai/config";
import {
  AiProviderError,
  type AiChatInput,
  type AiChatResult,
  type AiEmbeddingResult,
  type AiProvider,
  type AiTranscriptionInput,
  type AiTranscriptionResult,
  type AiTranscriptionUsage,
} from "@/server/ai/provider/types";

interface OpenAiProviderOptions {
  apiKey: string;
  chatModel: string;
  embeddingModel: string;
  transcribeModel?: string;
}

function isRetryable(error: AiProviderError): boolean {
  if (error.kind === "timeout" || error.kind === "rate_limited") {
    return true;
  }

  return error.kind === "provider_error" && (error.status === undefined || error.status >= 500);
}

function classifyOpenAiError(error: unknown): AiProviderError {
  if (error instanceof AiProviderError) {
    return error;
  }

  const candidate = (error ?? {}) as {
    name?: string;
    status?: number;
    code?: string;
    message?: string;
  };
  const name = candidate.name ?? "";
  const status = typeof candidate.status === "number" ? candidate.status : undefined;
  const code = candidate.code ?? "";
  const message = (candidate.message ?? "").toLowerCase();

  if (
    name === "APIConnectionTimeoutError" ||
    name === "AbortError" ||
    code === "ETIMEDOUT" ||
    message.includes("timeout") ||
    message.includes("timed out")
  ) {
    return new AiProviderError("timeout", "provider_timeout", { status });
  }

  if (status === 429 || name === "RateLimitError") {
    return new AiProviderError("rate_limited", "provider_rate_limited", { status });
  }

  if (status === 401 || status === 403) {
    return new AiProviderError("provider_error", "provider_auth_failed", { status });
  }

  if (status === 400 || status === 404) {
    return new AiProviderError("provider_error", "provider_invalid_request", { status });
  }

  if (status !== undefined && status >= 500) {
    return new AiProviderError("provider_error", "provider_error", { status });
  }

  if (
    name === "APIConnectionError" ||
    message.includes("connection") ||
    message.includes("econn")
  ) {
    return new AiProviderError("provider_error", "provider_connection_failed");
  }

  return new AiProviderError("provider_error", "provider_error", { status });
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let attempt = 0;

  for (;;) {
    try {
      return await operation();
    } catch (error) {
      const classified = classifyOpenAiError(error);

      if (attempt >= AI_MAX_RETRIES || !isRetryable(classified)) {
        throw classified;
      }

      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, AI_RETRY_DELAY_MS * attempt));
    }
  }
}

function isValidEmbeddingVector(vector: unknown): vector is number[] {
  return (
    Array.isArray(vector) &&
    vector.length === AI_EMBEDDING_DIMENSIONS &&
    vector.every((value) => typeof value === "number" && Number.isFinite(value))
  );
}

function toTokenNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function createOpenAiProvider(options: OpenAiProviderOptions): AiProvider {
  const client = new OpenAI({ apiKey: options.apiKey, maxRetries: 0 });

  return {
    name: "openai",

    async embedTexts(texts: string[]): Promise<AiEmbeddingResult> {
      if (texts.length === 0) {
        return { embeddings: [], model: options.embeddingModel };
      }

      return withRetry(async () => {
        const response = await client.embeddings.create(
          {
            model: options.embeddingModel,
            input: texts,
            dimensions: AI_EMBEDDING_DIMENSIONS,
          },
          { timeout: AI_EMBEDDING_TIMEOUT_MS, maxRetries: 0 },
        );

        const data = [...(response.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
        const embeddings = data.map((item) => item.embedding as unknown);

        if (
          embeddings.length !== texts.length ||
          embeddings.some((vector) => !isValidEmbeddingVector(vector))
        ) {
          throw new AiProviderError("invalid_response", "provider_invalid_embedding_response");
        }

        return {
          embeddings: embeddings as number[][],
          model:
            typeof response.model === "string" && response.model
              ? response.model
              : options.embeddingModel,
          usage: {
            inputTokens: toTokenNumber(response.usage?.prompt_tokens),
          },
        };
      });
    },

    async generateAnswer(input: AiChatInput): Promise<AiChatResult> {
      return withRetry(async () => {
        const response = await client.chat.completions.create(
          {
            model: options.chatModel,
            temperature: input.temperature ?? AI_CHAT_TEMPERATURE,
            max_completion_tokens: input.maxOutputTokens ?? AI_CHAT_MAX_OUTPUT_TOKENS,
            messages: [
              { role: "system", content: input.system },
              ...input.history.map((turn) => ({ role: turn.role, content: turn.content })),
              { role: "user", content: input.question },
            ],
          },
          { timeout: AI_CHAT_TIMEOUT_MS, maxRetries: 0 },
        );

        const content = response.choices?.[0]?.message?.content;

        if (typeof content !== "string" || content.trim().length === 0) {
          throw new AiProviderError("invalid_response", "provider_empty_response");
        }

        return {
          content: content.trim(),
          model:
            typeof response.model === "string" && response.model
              ? response.model
              : options.chatModel,
          usage: {
            inputTokens: toTokenNumber(response.usage?.prompt_tokens),
            outputTokens: toTokenNumber(response.usage?.completion_tokens),
          },
        };
      });
    },

    async transcribeAudio(input: AiTranscriptionInput): Promise<AiTranscriptionResult> {
      const model = options.transcribeModel ?? AI_DEFAULT_TRANSCRIBE_MODEL;

      return withRetry(async () => {
        const file = new File([new Uint8Array(input.audio)], input.filename, {
          type: input.mimeType,
        });

        const response = await client.audio.transcriptions.create(
          {
            file,
            model,
            language: input.language ?? "pt",
            response_format: "json",
          },
          { timeout: AI_TRANSCRIPTION_TIMEOUT_MS, maxRetries: 0 },
        );

        const text = typeof response.text === "string" ? response.text.trim() : "";
        const rawUsage = (response as { usage?: unknown }).usage;
        let usage: AiTranscriptionUsage | undefined;

        if (rawUsage && typeof rawUsage === "object") {
          const record = rawUsage as Record<string, unknown>;

          if (record.type === "tokens") {
            const details =
              record.input_token_details && typeof record.input_token_details === "object"
                ? (record.input_token_details as Record<string, unknown>)
                : null;
            usage = {
              inputTokens: toTokenNumber(record.input_tokens),
              outputTokens: toTokenNumber(record.output_tokens),
              audioTokens: details ? toTokenNumber(details.audio_tokens) : undefined,
            };
          } else if (record.type === "duration") {
            usage = { audioSeconds: toTokenNumber(record.seconds) };
          }
        }

        return { text, model, usage };
      });
    },
  };
}

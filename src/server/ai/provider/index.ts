import "server-only";

import { getAiConfig, getTranscriptionAiConfig } from "@/lib/ai/config";
import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env";
import { createOpenAiProvider } from "@/server/ai/provider/openai";
import type { AiProvider } from "@/server/ai/provider/types";

/**
 * Fábrica do provedor de IA. Sem `OPENAI_API_KEY`, lança
 * `AppError("AI_NOT_CONFIGURED")` de forma controlada (sem chamada externa).
 */
export function isAiConfigured(): boolean {
  return getAiConfig().configured;
}

export function getAiProvider(): AiProvider {
  const env = getServerEnv();

  if (!env.OPENAI_API_KEY) {
    throw new AppError("AI_NOT_CONFIGURED");
  }

  const config = getAiConfig();
  const transcriptionConfig = getTranscriptionAiConfig();

  return createOpenAiProvider({
    apiKey: env.OPENAI_API_KEY,
    chatModel: config.chatModel,
    embeddingModel: config.embeddingModel,
    transcribeModel: transcriptionConfig.model,
  });
}

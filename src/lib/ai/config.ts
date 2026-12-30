import { getServerEnv } from "@/lib/env";

/**
 * Configuração e parâmetros do Incremento 3 (Assistente de IA / RAG).
 * Valores aprovados pelo PO (29/12/2026): chat `gpt-4o-mini`, embeddings
 * `text-embedding-3-small` (1536 dimensões) e limites D-20.
 */

export {
  ASSISTANT_HISTORY_CHAR_LIMIT as AI_HISTORY_CHAR_LIMIT,
  ASSISTANT_HISTORY_MESSAGE_LIMIT as AI_HISTORY_MESSAGE_LIMIT,
  ASSISTANT_MAX_QUESTION_CHARS as AI_MAX_QUESTION_CHARS,
} from "@/lib/assistant/constants";

export const AI_EMBEDDING_DIMENSIONS = 1536;
export const AI_EMBEDDING_BATCH_SIZE = 64;
export const AI_DEFAULT_USER_HOURLY_LIMIT = 20;
export const AI_DEFAULT_ORG_MONTHLY_LIMIT = 300;
export const AI_DEFAULT_RETRIEVAL_TOP_K = 8;
export const AI_DEFAULT_MIN_SIMILARITY = 0.3;
export const AI_MAX_RETRIEVAL_TOP_K = 20;
export const AI_DEFAULT_CHAT_MODEL = "gpt-4o-mini";
export const AI_DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";
export const AI_EMBEDDING_TIMEOUT_MS = 10_000;
export const AI_CHAT_TIMEOUT_MS = 25_000;
export const AI_MAX_RETRIES = 1;
export const AI_RETRY_DELAY_MS = 250;
export const AI_CHAT_MAX_OUTPUT_TOKENS = 900;
export const AI_CHAT_TEMPERATURE = 0.2;
export const ANNOUNCEMENT_DEFAULT_USER_HOURLY_LIMIT = 10;
export const ANNOUNCEMENT_DEFAULT_ORG_MONTHLY_LIMIT = 100;
export const ANNOUNCEMENT_CHAT_MAX_OUTPUT_TOKENS = 3000;
export const MINUTE_DEFAULT_USER_HOURLY_LIMIT = 5;
export const MINUTE_DEFAULT_ORG_MONTHLY_LIMIT = 50;
export const MINUTE_CHAT_MAX_OUTPUT_TOKENS = 6000;
export const MINUTE_MAX_PROMPT_CHARS = 32000;
export const AI_DEFAULT_TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";
export const AI_TRANSCRIPTION_TIMEOUT_MS = 45_000;
export const TRANSCRIPTION_DEFAULT_USER_HOURLY_LIMIT = 20;
export const TRANSCRIPTION_DEFAULT_ORG_MONTHLY_MINUTES = 300;

export interface AiConfig {
  configured: boolean;
  chatModel: string;
  embeddingModel: string;
  userHourlyLimit: number;
  orgMonthlyLimit: number;
  retrievalTopK: number;
  minSimilarity: number;
}

export function getAiConfig(): AiConfig {
  const env = getServerEnv();

  return {
    configured: Boolean(env.OPENAI_API_KEY),
    chatModel: env.OPENAI_CHAT_MODEL ?? AI_DEFAULT_CHAT_MODEL,
    embeddingModel: env.OPENAI_EMBEDDING_MODEL ?? AI_DEFAULT_EMBEDDING_MODEL,
    userHourlyLimit: env.AI_USER_HOURLY_LIMIT ?? AI_DEFAULT_USER_HOURLY_LIMIT,
    orgMonthlyLimit: env.AI_ORG_MONTHLY_LIMIT ?? AI_DEFAULT_ORG_MONTHLY_LIMIT,
    retrievalTopK: env.AI_RETRIEVAL_TOP_K ?? AI_DEFAULT_RETRIEVAL_TOP_K,
    minSimilarity: env.AI_RETRIEVAL_MIN_SIMILARITY ?? AI_DEFAULT_MIN_SIMILARITY,
  };
}

export interface AnnouncementAiConfig {
  userHourlyLimit: number;
  orgMonthlyLimit: number;
  retrievalTopK: number;
  minSimilarity: number;
  chatModel: string;
  embeddingModel: string;
  maxOutputTokens: number;
}

export function getAnnouncementAiConfig(): AnnouncementAiConfig {
  const env = getServerEnv();

  return {
    userHourlyLimit: env.ANNOUNCEMENT_USER_HOURLY_LIMIT ?? ANNOUNCEMENT_DEFAULT_USER_HOURLY_LIMIT,
    orgMonthlyLimit: env.ANNOUNCEMENT_ORG_MONTHLY_LIMIT ?? ANNOUNCEMENT_DEFAULT_ORG_MONTHLY_LIMIT,
    retrievalTopK: env.AI_RETRIEVAL_TOP_K ?? AI_DEFAULT_RETRIEVAL_TOP_K,
    minSimilarity: env.AI_RETRIEVAL_MIN_SIMILARITY ?? AI_DEFAULT_MIN_SIMILARITY,
    chatModel: env.OPENAI_CHAT_MODEL ?? AI_DEFAULT_CHAT_MODEL,
    embeddingModel: env.OPENAI_EMBEDDING_MODEL ?? AI_DEFAULT_EMBEDDING_MODEL,
    maxOutputTokens: ANNOUNCEMENT_CHAT_MAX_OUTPUT_TOKENS,
  };
}

export interface MinuteAiConfig {
  userHourlyLimit: number;
  orgMonthlyLimit: number;
  chatModel: string;
  maxOutputTokens: number;
  maxPromptChars: number;
}

export function getMinuteAiConfig(): MinuteAiConfig {
  const env = getServerEnv();

  return {
    userHourlyLimit: env.MINUTE_USER_HOURLY_LIMIT ?? MINUTE_DEFAULT_USER_HOURLY_LIMIT,
    orgMonthlyLimit: env.MINUTE_ORG_MONTHLY_LIMIT ?? MINUTE_DEFAULT_ORG_MONTHLY_LIMIT,
    chatModel: env.OPENAI_CHAT_MODEL ?? AI_DEFAULT_CHAT_MODEL,
    maxOutputTokens: MINUTE_CHAT_MAX_OUTPUT_TOKENS,
    maxPromptChars: MINUTE_MAX_PROMPT_CHARS,
  };
}

export interface TranscriptionAiConfig {
  configured: boolean;
  model: string;
  userHourlyLimit: number;
  orgMonthlyMinutes: number;
  timeoutMs: number;
}

export function getTranscriptionAiConfig(): TranscriptionAiConfig {
  const env = getServerEnv();

  return {
    configured: Boolean(env.OPENAI_API_KEY),
    model: env.OPENAI_TRANSCRIBE_MODEL ?? AI_DEFAULT_TRANSCRIBE_MODEL,
    userHourlyLimit: env.TRANSCRIPTION_USER_HOURLY_LIMIT ?? TRANSCRIPTION_DEFAULT_USER_HOURLY_LIMIT,
    orgMonthlyMinutes:
      env.TRANSCRIPTION_ORG_MONTHLY_MINUTES ?? TRANSCRIPTION_DEFAULT_ORG_MONTHLY_MINUTES,
    timeoutMs: AI_TRANSCRIPTION_TIMEOUT_MS,
  };
}

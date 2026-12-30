import "server-only";

/**
 * Interfaces da camada desacoplada de provedor de IA (D-15 / RNF-05).
 * Implementação inicial: OpenAI. Sem fallback automático (D-23).
 */

export type AiProviderErrorKind =
  "not_configured" | "timeout" | "rate_limited" | "provider_error" | "invalid_response";

export class AiProviderError extends Error {
  readonly kind: AiProviderErrorKind;
  readonly code: string;
  readonly status?: number;

  constructor(kind: AiProviderErrorKind, code: string, options: { status?: number } = {}) {
    super(code);
    this.name = "AiProviderError";
    this.kind = kind;
    this.code = code;
    this.status = options.status;
  }
}

export interface AiTokenUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface AiEmbeddingResult {
  embeddings: number[][];
  model: string;
  usage?: AiTokenUsage;
}

export interface AiChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AiChatInput {
  system: string;
  history: AiChatTurn[];
  question: string;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface AiChatResult {
  content: string;
  model: string;
  usage?: AiTokenUsage;
}

export interface AiTranscriptionUsage {
  inputTokens?: number;
  outputTokens?: number;
  audioTokens?: number;
  audioSeconds?: number;
}

export interface AiTranscriptionInput {
  audio: Uint8Array;
  filename: string;
  mimeType: string;
  language?: string;
}

export interface AiTranscriptionResult {
  text: string;
  model: string;
  usage?: AiTranscriptionUsage;
}

export interface AiProvider {
  readonly name: string;
  embedTexts(texts: string[]): Promise<AiEmbeddingResult>;
  generateAnswer(input: AiChatInput): Promise<AiChatResult>;
  transcribeAudio(input: AiTranscriptionInput): Promise<AiTranscriptionResult>;
}

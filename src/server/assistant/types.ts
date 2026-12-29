import type { ActionFieldErrors } from "@/lib/errors";

export interface AssistantCitation {
  index: number;
  document_id: string;
  document_title: string;
  page_number: number | null;
  chunk_index: number;
  excerpt: string;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
  similarity: number;
}

export interface ConversationRow {
  id: string;
  condominium_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  citations: unknown;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  created_at: string;
}

export interface AssistantMessageView {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: AssistantCitation[];
  model: string | null;
  createdAt: string;
}

export interface AiUsageSummary {
  userUsedHour: number;
  userLimitHour: number;
  orgUsedMonth: number;
  orgLimitMonth: number;
}

export interface CondominiumIndexingSummary {
  indexed: number;
  pending: number;
  indexing: number;
  failed: number;
  notIndexed: number;
  total: number;
}

export interface ActionErrorState {
  ok: false;
  message?: string;
  formError?: string;
  fieldErrors?: ActionFieldErrors;
}

export type AskAssistantQuestionResult =
  | {
      ok: true;
      conversationId: string;
      questionMessage: AssistantMessageView;
      answerMessage: AssistantMessageView;
    }
  | ActionErrorState;

export type DeleteConversationResult = { ok: true; message: string } | ActionErrorState;

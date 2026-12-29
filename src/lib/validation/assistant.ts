import { z } from "zod";

import { ASSISTANT_MAX_QUESTION_CHARS } from "@/lib/assistant/constants";
import { documentUuidSchema } from "@/lib/validation/document";

/**
 * Validação do assistente (Incremento 3 — D-19/D-20/ER-01).
 */

export const assistantQuestionSchema = z
  .string()
  .trim()
  .min(1, { message: "Digite sua pergunta." })
  .max(ASSISTANT_MAX_QUESTION_CHARS, {
    message: `A pergunta deve ter no máximo ${ASSISTANT_MAX_QUESTION_CHARS.toLocaleString("pt-BR")} caracteres.`,
  });

export const askAssistantQuestionSchema = z.object({
  condominiumId: documentUuidSchema,
  conversationId: documentUuidSchema.optional(),
  question: assistantQuestionSchema,
});

export const assistantConversationSchema = z.object({
  condominiumId: documentUuidSchema,
  conversationId: documentUuidSchema,
});

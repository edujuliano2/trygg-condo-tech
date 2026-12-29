import { describe, expect, it } from "vitest";

import {
  askAssistantQuestionSchema,
  assistantConversationSchema,
  assistantQuestionSchema,
} from "@/lib/validation/assistant";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CONV = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("assistantQuestionSchema", () => {
  it("aceita pergunta válida com trim", () => {
    expect(assistantQuestionSchema.parse("  Qual o horário da portaria?  ")).toBe(
      "Qual o horário da portaria?",
    );
  });

  it("rejeita pergunta vazia com mensagem pt-BR", () => {
    const result = assistantQuestionSchema.safeParse("   ");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Digite sua pergunta.");
    }
  });

  it("rejeita pergunta acima de 2.000 caracteres", () => {
    const result = assistantQuestionSchema.safeParse("a".repeat(2001));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/no máximo 2\.000 caracteres/);
    }
  });

  it("aceita exatamente 2.000 caracteres", () => {
    expect(assistantQuestionSchema.safeParse("a".repeat(2000)).success).toBe(true);
  });
});

describe("askAssistantQuestionSchema", () => {
  it("valida ids e aceita conversationId opcional", () => {
    const result = askAssistantQuestionSchema.safeParse({
      condominiumId: CONDO,
      conversationId: undefined,
      question: "Pergunta",
    });
    expect(result.success).toBe(true);
  });

  it("rejeita ids inválidos", () => {
    const result = askAssistantQuestionSchema.safeParse({
      condominiumId: "invalido",
      conversationId: "tambem-invalido",
      question: "Pergunta",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      expect(paths).toContain("condominiumId");
      expect(paths).toContain("conversationId");
    }
  });

  it("valida conversa para exclusão", () => {
    expect(
      assistantConversationSchema.safeParse({ condominiumId: CONDO, conversationId: CONV }).success,
    ).toBe(true);
    expect(
      assistantConversationSchema.safeParse({ condominiumId: CONDO, conversationId: "x" }).success,
    ).toBe(false);
  });
});

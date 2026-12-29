import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getActionAuthContextMock,
  getCondominiumForOrganizationMock,
  getConversationForUserMock,
  askAssistantQuestionMock,
  deleteConversationRecordMock,
  writeAuditLogMock,
  revalidatePathMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  getActionAuthContextMock: vi.fn(),
  getCondominiumForOrganizationMock: vi.fn(),
  getConversationForUserMock: vi.fn(),
  askAssistantQuestionMock: vi.fn(),
  deleteConversationRecordMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: getActionAuthContextMock,
}));

vi.mock("@/server/documents/service", () => ({
  getCondominiumForOrganization: getCondominiumForOrganizationMock,
}));

vi.mock("@/server/assistant/service", () => ({
  askAssistantQuestion: askAssistantQuestionMock,
  deleteConversationRecord: deleteConversationRecordMock,
  getConversationForUser: getConversationForUserMock,
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { AppError, ERROR_MESSAGES } from "@/lib/errors";
import {
  askAssistantQuestionAction,
  deleteConversationAction,
} from "@/app/(app)/condominios/[id]/assistente/actions";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CONV = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const validAnswer = {
  conversationId: CONV,
  questionMessage: {
    id: "m1",
    role: "user" as const,
    content: "Pergunta",
    citations: [],
    model: null,
    createdAt: "2026-12-29T12:00:00Z",
  },
  answerMessage: {
    id: "m2",
    role: "assistant" as const,
    content: "Resposta",
    citations: [],
    model: "gpt-4o-mini",
    createdAt: "2026-12-29T12:00:01Z",
  },
};

function setupAuth() {
  getActionAuthContextMock.mockResolvedValue({
    ok: true,
    supabase: { from: vi.fn(), rpc: vi.fn() },
    context: {
      user: { id: "user-1", email: "user@example.com" },
      organization: { id: ORG, name: "Organização A" },
      membership: { id: "m1", organization_id: ORG, user_id: "user-1", role: "owner" as const },
      role: "owner" as const,
    },
  });
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

beforeEach(() => {
  getActionAuthContextMock.mockReset();
  getCondominiumForOrganizationMock.mockReset();
  getConversationForUserMock.mockReset();
  askAssistantQuestionMock.mockReset();
  deleteConversationRecordMock.mockReset();
  writeAuditLogMock.mockReset();
  writeAuditLogMock.mockResolvedValue(true);
  revalidatePathMock.mockReset();
  captureExceptionMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("askAssistantQuestionAction", () => {
  it("valida a pergunta antes de autenticar (ER-01)", async () => {
    const result = await askAssistantQuestionAction(
      makeFormData({ condominiumId: CONDO, question: "   " }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.question?.[0]).toBe("Digite sua pergunta.");
    }
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("encerra pergunta com resposta do serviço e revalida a página", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    askAssistantQuestionMock.mockResolvedValue(validAnswer);

    const result = await askAssistantQuestionAction(
      makeFormData({ condominiumId: CONDO, question: "Qual o horário da portaria?" }),
    );

    expect(result).toEqual({ ok: true, ...validAnswer });
    expect(askAssistantQuestionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        organizationId: ORG,
        condominiumId: CONDO,
        conversationId: undefined,
        question: "Qual o horário da portaria?",
      }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/assistente`);
  });

  it("nega condomínio de outro tenant com auditoria", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue(null);

    const result = await askAssistantQuestionAction(
      makeFormData({ condominiumId: CONDO, question: "Pergunta" }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.NOT_FOUND);
    }
    expect(askAssistantQuestionMock).not.toHaveBeenCalled();
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "condominium",
        resourceId: CONDO,
      }),
    );
  });

  it("nega conversa de outro usuário/organização com auditoria (ER-06)", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getConversationForUserMock.mockResolvedValue(null);

    const result = await askAssistantQuestionAction(
      makeFormData({ condominiumId: CONDO, conversationId: CONV, question: "Pergunta" }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.CONVERSATION_NOT_FOUND);
    }
    expect(askAssistantQuestionMock).not.toHaveBeenCalled();
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "conversation",
        resourceId: CONV,
      }),
    );
  });

  it("mapeia erro de limite do serviço para mensagem amigável", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    askAssistantQuestionMock.mockRejectedValue(
      new AppError("AI_USAGE_LIMIT_EXCEEDED", {
        userMessage: "Você atingiu o limite de 20 perguntas nesta hora.",
      }),
    );

    const result = await askAssistantQuestionAction(
      makeFormData({ condominiumId: CONDO, question: "Pergunta" }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe("Você atingiu o limite de 20 perguntas nesta hora.");
    }
  });
});

describe("deleteConversationAction", () => {
  it("exclui conversa própria e revalida a página", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getConversationForUserMock.mockResolvedValue({ id: CONV });
    deleteConversationRecordMock.mockResolvedValue(true);

    const result = await deleteConversationAction(
      makeFormData({ condominiumId: CONDO, conversationId: CONV }),
    );

    expect(result).toEqual({ ok: true, message: "Conversa excluída com sucesso." });
    expect(deleteConversationRecordMock).toHaveBeenCalledWith(expect.anything(), CONDO, CONV);
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO}/assistente`);
  });

  it("nega exclusão de conversa de outro usuário/tenant com auditoria", async () => {
    setupAuth();
    getCondominiumForOrganizationMock.mockResolvedValue({ id: CONDO, name: "Bloco A" });
    getConversationForUserMock.mockResolvedValue(null);

    const result = await deleteConversationAction(
      makeFormData({ condominiumId: CONDO, conversationId: CONV }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(ERROR_MESSAGES.CONVERSATION_NOT_FOUND);
    }
    expect(deleteConversationRecordMock).not.toHaveBeenCalled();
    expect(writeAuditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "conversation",
      }),
    );
  });
});

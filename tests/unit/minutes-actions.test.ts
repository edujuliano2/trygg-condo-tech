import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  condominiumMock,
  generateMock,
  saveMock,
  approveMock,
  startRevisionMock,
  deleteMock,
  getDetailMock,
  auditMock,
  revalidateMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  condominiumMock: vi.fn(),
  generateMock: vi.fn(),
  saveMock: vi.fn(),
  approveMock: vi.fn(),
  startRevisionMock: vi.fn(),
  deleteMock: vi.fn(),
  getDetailMock: vi.fn(),
  auditMock: vi.fn(async () => true),
  revalidateMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("@/server/audit/audit-logger", () => ({ writeAuditLog: auditMock }));
vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: authMock,
}));
vi.mock("@/server/documents/service", () => ({
  getCondominiumForOrganization: condominiumMock,
}));
vi.mock("@/server/minutes/service", () => ({
  generateMinute: generateMock,
  updateMinuteDraft: saveMock,
  startMinuteRevision: startRevisionMock,
  approveMinuteRecord: approveMock,
  deleteMinuteRecord: deleteMock,
  getMinuteDetail: getDetailMock,
}));
vi.mock("@/lib/ai/config", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/ai/config")>();
  return {
    ...original,
    getMinuteAiConfig: () => ({
      userHourlyLimit: 5,
      orgMonthlyLimit: 50,
      chatModel: "gpt-4o-mini",
      maxOutputTokens: 6000,
      maxPromptChars: 32000,
    }),
  };
});

import {
  approveMinuteAction,
  deleteMinuteAction,
  generateMinuteAction,
  saveMinuteDraftAction,
  startMinuteRevisionAction,
} from "@/app/(app)/condominios/[id]/atas/actions";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

const authContext = {
  ok: true as const,
  supabase: {},
  context: {
    organization: { id: "org-1", name: "Org" },
    user: { id: "user-1" },
    role: "member" as const,
  },
};

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }
  return data;
}

function validMinuteForm(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    condominiumId: CONDO,
    meetingType: "ago",
    meetingTypeOther: "",
    meetingDate: "2026-12-30",
    meetingTime: "19:00",
    location: "Salão",
    participants: JSON.stringify([{ name: "Ana Silva", role: "Síndica" }]),
    agendaItems: JSON.stringify(["Aprovação do orçamento"]),
    deliberations: "Orçamento aprovado.",
    notes: "Reunião no salão.",
    ...overrides,
  };
}

beforeEach(() => {
  authMock.mockReset();
  condominiumMock.mockReset();
  generateMock.mockReset();
  saveMock.mockReset();
  approveMock.mockReset();
  startRevisionMock.mockReset();
  deleteMock.mockReset();
  getDetailMock.mockReset();
  auditMock.mockClear();
  revalidateMock.mockReset();
  authMock.mockResolvedValue(authContext);
  condominiumMock.mockResolvedValue({ id: CONDO, name: "Condomínio Alfa" });
});

describe("ações de atas", () => {
  it("valida entrada inválida (sem pauta) sem chamar auth/serviço", async () => {
    const result = await generateMinuteAction(
      formData(validMinuteForm({ agendaItems: JSON.stringify([]) })),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.agendaItems?.[0]).toBeDefined();
    expect(authMock).not.toHaveBeenCalled();
    expect(generateMock).not.toHaveBeenCalled();
  });

  it("rejeita JSON inválido de participantes/pautas sem chamar auth", async () => {
    const result = await generateMinuteAction(
      formData(validMinuteForm({ participants: "não é json" })),
    );
    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.participants?.[0]).toContain("inválidos");
    expect(authMock).not.toHaveBeenCalled();
  });

  it("gera ata com entrada estruturada e retorna id/versão/lock com revalidação", async () => {
    generateMock.mockResolvedValue({
      ok: true,
      minuteId: "minute-1",
      versionNumber: 1,
      lockVersion: 1,
    });

    const result = await generateMinuteAction(formData(validMinuteForm()));

    expect(result).toMatchObject({ ok: true, minuteId: "minute-1", versionNumber: 1 });
    expect(generateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        condominiumId: CONDO,
        condominiumName: "Condomínio Alfa",
        userId: "user-1",
        organizationId: "org-1",
        meeting: {
          meetingType: "ago",
          meetingTypeOther: null,
          meetingDate: "2026-12-30",
          meetingTime: "19:00",
          location: "Salão",
          participants: [{ name: "Ana Silva", role: "Síndica" }],
          agendaItems: ["Aprovação do orçamento"],
          deliberations: "Orçamento aprovado.",
          notes: "Reunião no salão.",
        },
      }),
    );
    expect(revalidateMock).toHaveBeenCalledWith(`/condominios/${CONDO}/atas`);
    expect(revalidateMock).toHaveBeenCalledWith(`/condominios/${CONDO}/atas/minute-1`);
  });

  it("nega condomínio de outra organização com auditoria de acesso negado", async () => {
    condominiumMock.mockResolvedValue(null);

    const result = await generateMinuteAction(formData(validMinuteForm()));

    expect(result.ok).toBe(false);
    expect(generateMock).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "condominium",
        resourceId: CONDO,
      }),
    );
  });

  it("nega geração de nova versão para ata inexistente com auditoria genérica", async () => {
    getDetailMock.mockResolvedValue(null);

    const result = await generateMinuteAction(
      formData(validMinuteForm({ minuteId: MINUTE, expectedLockVersion: "2" })),
    );

    expect(result).toMatchObject({ ok: false, formError: "Ata não encontrada." });
    expect(generateMock).not.toHaveBeenCalled();
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "security.access_denied",
        resourceType: "meeting_minute",
        resourceId: MINUTE,
      }),
    );
  });

  it("retorna conflito ao salvar rascunho com lock divergente", async () => {
    saveMock.mockResolvedValue({
      ok: false,
      code: "CONFLICT",
      message: "Esta ata foi alterada após a sua abertura.",
      currentLockVersion: 4,
    });

    const result = await saveMinuteDraftAction(
      formData({
        condominiumId: CONDO,
        minuteId: MINUTE,
        expectedLockVersion: "2",
        title: "Título",
        body: "Corpo",
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      conflict: true,
      currentLockVersion: 4,
    });
    expect(revalidateMock).not.toHaveBeenCalled();
  });

  it("aprova, inicia revisão e exclui ata pelas actions", async () => {
    approveMock.mockResolvedValue({
      ok: true,
      lockVersion: 3,
      message: "Ata aprovada com sucesso.",
    });
    startRevisionMock.mockResolvedValue({
      ok: true,
      lockVersion: 4,
      versionNumber: 2,
      message: "Nova versão em rascunho criada para edição.",
    });
    deleteMock.mockResolvedValue({ ok: true, message: "Ata excluída com sucesso." });

    const ids = {
      condominiumId: CONDO,
      minuteId: MINUTE,
      expectedLockVersion: "2",
    };

    expect(await approveMinuteAction(formData(ids))).toMatchObject({
      ok: true,
      lockVersion: 3,
    });
    expect(await startMinuteRevisionAction(formData(ids))).toMatchObject({
      ok: true,
      lockVersion: 4,
      versionNumber: 2,
    });
    expect(
      await deleteMinuteAction(formData({ condominiumId: CONDO, minuteId: MINUTE })),
    ).toMatchObject({ ok: true });
  });
});

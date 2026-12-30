import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  condominiumMock,
  generateMock,
  saveMock,
  getDetailMock,
  auditMock,
  revalidateMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  condominiumMock: vi.fn(),
  generateMock: vi.fn(),
  saveMock: vi.fn(),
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
vi.mock("@/server/announcements/service", () => ({
  generateAnnouncement: generateMock,
  updateAnnouncementDraft: saveMock,
  startAnnouncementRevision: vi.fn(),
  approveAnnouncementRecord: vi.fn(),
  deleteAnnouncementRecord: vi.fn(),
  getAnnouncementDetail: getDetailMock,
}));
vi.mock("@/lib/ai/config", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/ai/config")>();
  return {
    ...original,
    getAnnouncementAiConfig: () => ({
      userHourlyLimit: 10,
      orgMonthlyLimit: 100,
      retrievalTopK: 8,
      minSimilarity: 0.3,
      chatModel: "gpt-4o-mini",
      embeddingModel: "text-embedding-3-small",
      maxOutputTokens: 3000,
    }),
  };
});

import {
  generateAnnouncementAction,
  saveAnnouncementDraftAction,
} from "@/app/(app)/condominios/[id]/comunicados/actions";

const CONDO = "11111111-1111-4111-8111-111111111111";
const ANN = "22222222-2222-4222-8222-222222222222";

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

beforeEach(() => {
  authMock.mockReset();
  condominiumMock.mockReset();
  generateMock.mockReset();
  saveMock.mockReset();
  getDetailMock.mockReset();
  auditMock.mockClear();
  revalidateMock.mockReset();
  authMock.mockResolvedValue(authContext);
  condominiumMock.mockResolvedValue({ id: CONDO, name: "Condomínio Alfa" });
});

describe("ações de comunicados", () => {
  it("valida solicitação vazia sem chamar auth/serviço", async () => {
    const result = await generateAnnouncementAction(
      formData({ condominiumId: CONDO, solicitation: "   " }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.solicitation?.[0]).toBeDefined();
    expect(authMock).not.toHaveBeenCalled();
    expect(generateMock).not.toHaveBeenCalled();
  });

  it("gera comunicado e retorna id/versão/lock com revalidação", async () => {
    generateMock.mockResolvedValue({
      ok: true,
      announcementId: "ann-1",
      versionNumber: 1,
      lockVersion: 1,
    });

    const result = await generateAnnouncementAction(
      formData({ condominiumId: CONDO, solicitation: "Avisar manutenção" }),
    );

    expect(result).toMatchObject({ ok: true, announcementId: "ann-1", versionNumber: 1 });
    expect(generateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        condominiumId: CONDO,
        condominiumName: "Condomínio Alfa",
        userId: "user-1",
        organizationId: "org-1",
        solicitation: "Avisar manutenção",
      }),
    );
    expect(revalidateMock).toHaveBeenCalledWith(`/condominios/${CONDO}/comunicados`);
  });

  it("nega condomínio de outra organização com auditoria de acesso negado", async () => {
    condominiumMock.mockResolvedValue(null);

    const result = await generateAnnouncementAction(
      formData({ condominiumId: CONDO, solicitation: "Avisar manutenção" }),
    );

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

  it("retorna conflito ao salvar rascunho com lock divergente", async () => {
    saveMock.mockResolvedValue({
      ok: false,
      code: "CONFLICT",
      message: "Este comunicado foi alterado após a sua abertura.",
      currentLockVersion: 4,
    });

    const result = await saveAnnouncementDraftAction(
      formData({
        condominiumId: CONDO,
        announcementId: ANN,
        expectedLockVersion: "2",
        title: "Título",
        subject: "Avisos de manutenção",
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
});

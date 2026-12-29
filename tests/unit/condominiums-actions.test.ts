import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getActionAuthContextMock,
  createCondominiumMock,
  updateCondominiumMock,
  writeAuditLogMock,
  revalidatePathMock,
  redirectMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  getActionAuthContextMock: vi.fn(),
  createCondominiumMock: vi.fn(),
  updateCondominiumMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  redirectMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: getActionAuthContextMock,
}));

vi.mock("@/server/condominiums/service", () => ({
  createCondominium: createCondominiumMock,
  updateCondominium: updateCondominiumMock,
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { AppError } from "@/lib/errors";
import { createCondominiumAction, updateCondominiumAction } from "@/app/(app)/condominios/actions";

const ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONDO_ID = "11111111-1111-4111-8111-111111111111";

function setupAuth(role: "owner" | "member" = "owner") {
  const auth = {
    ok: true as const,
    supabase: { from: vi.fn() },
    context: {
      user: { id: "user-1", email: "user@example.com" },
      organization: { id: ORG_ID, name: "Organização A" },
      membership: {
        id: "member-1",
        organization_id: ORG_ID,
        user_id: "user-1",
        role,
      },
      role,
    },
  };
  getActionAuthContextMock.mockResolvedValue(auth);
  return auth;
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

describe("createCondominiumAction", () => {
  beforeEach(() => {
    getActionAuthContextMock.mockReset();
    createCondominiumMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    revalidatePathMock.mockReset();
    redirectMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
  });

  it("valida nome obrigatório antes de autenticar", async () => {
    const result = await createCondominiumAction(makeFormData({ name: "   ", address: "" }));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.name?.[0]).toBe("Informe o nome do condomínio.");
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("retorna UNAUTHENTICATED sem sessão", async () => {
    getActionAuthContextMock.mockResolvedValue({
      ok: false,
      error: new AppError("UNAUTHENTICATED"),
    });

    const result = await createCondominiumAction(makeFormData({ name: "Bloco A", address: "" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Sua sessão expirou. Entre novamente.");
  });

  it("cria usando o organization_id do contexto (ignora organization_id do formulário)", async () => {
    const { supabase } = setupAuth();
    createCondominiumMock.mockResolvedValue(CONDO_ID);

    await expect(
      createCondominiumAction(
        makeFormData({
          name: "  Bloco A  ",
          address: "   ",
          organization_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        }),
      ),
    ).rejects.toThrow(`NEXT_REDIRECT:/condominios/${CONDO_ID}`);

    expect(createCondominiumMock).toHaveBeenCalledWith(supabase, ORG_ID, {
      name: "Bloco A",
      address: null,
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/condominios");
  });

  it("permite que member crie condomínio na própria organização (D-03)", async () => {
    const { supabase } = setupAuth("member");
    createCondominiumMock.mockResolvedValue(CONDO_ID);

    await expect(
      createCondominiumAction(makeFormData({ name: "Bloco Member", address: "" })),
    ).rejects.toThrow(`NEXT_REDIRECT:/condominios/${CONDO_ID}`);

    expect(createCondominiumMock).toHaveBeenCalledWith(supabase, ORG_ID, {
      name: "Bloco Member",
      address: null,
    });
  });

  it("trata duplicidade (23505) como erro de campo no nome", async () => {
    setupAuth();
    createCondominiumMock.mockRejectedValue(
      new AppError("CONFLICT", {
        userMessage: "Já existe um condomínio com este nome nesta organização.",
        fieldErrors: { name: ["Já existe um condomínio com este nome nesta organização."] },
      }),
    );

    const result = await createCondominiumAction(makeFormData({ name: "Bloco A", address: "" }));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.name?.[0]).toBe(
      "Já existe um condomínio com este nome nesta organização.",
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("em falha inesperada retorna mensagem genérica e captura no Sentry", async () => {
    setupAuth();
    createCondominiumMock.mockRejectedValue(new AppError("SERVICE_UNAVAILABLE"));

    const result = await createCondominiumAction(makeFormData({ name: "Bloco A", address: "" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Não foi possível concluir agora. Tente novamente em instantes.");
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock.mock.calls[0]?.[1]).toMatchObject({
      tags: { feature: "condominiums", errorCode: "SERVICE_UNAVAILABLE" },
    });
  });
});

describe("updateCondominiumAction", () => {
  beforeEach(() => {
    getActionAuthContextMock.mockReset();
    updateCondominiumMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    revalidatePathMock.mockReset();
    redirectMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("valida id UUID e campos antes de autenticar", async () => {
    const result = await updateCondominiumAction(
      makeFormData({ id: "invalido", name: "", address: "" }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.id).toBeDefined();
    expect(result.fieldErrors?.name).toBeDefined();
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("audita security.access_denied e não revela existência quando não atualizado", async () => {
    const { supabase } = setupAuth();
    updateCondominiumMock.mockResolvedValue(false);

    const result = await updateCondominiumAction(
      makeFormData({ id: CONDO_ID, name: "Bloco A", address: "" }),
    );

    expect(result).toEqual({ ok: false, formError: "Condomínio não encontrado." });
    expect(updateCondominiumMock).toHaveBeenCalledWith(supabase, ORG_ID, CONDO_ID, {
      name: "Bloco A",
      address: null,
    });
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: ORG_ID,
      action: "security.access_denied",
      resourceType: "condominium",
      resourceId: CONDO_ID,
      metadata: {
        operation: "update_condominium",
        attempted_resource_type: "condominium",
        attempted_resource_id: CONDO_ID,
        reason: "not_found_or_forbidden",
      },
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("em sucesso atualiza, revalida lista e detalhe e retorna feedback", async () => {
    const { supabase } = setupAuth();
    updateCondominiumMock.mockResolvedValue(true);

    const result = await updateCondominiumAction(
      makeFormData({
        id: CONDO_ID,
        name: "  Bloco A Editado  ",
        address: " Rua B, 2 ",
        organization_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    );

    expect(result).toEqual({ ok: true, message: "Condomínio atualizado com sucesso." });
    expect(updateCondominiumMock).toHaveBeenCalledWith(supabase, ORG_ID, CONDO_ID, {
      name: "Bloco A Editado",
      address: "Rua B, 2",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/condominios");
    expect(revalidatePathMock).toHaveBeenCalledWith(`/condominios/${CONDO_ID}`);
  });

  it("trata duplicidade na edição como erro de campo no nome", async () => {
    setupAuth();
    updateCondominiumMock.mockRejectedValue(
      new AppError("CONFLICT", {
        userMessage: "Já existe um condomínio com este nome nesta organização.",
        fieldErrors: { name: ["Já existe um condomínio com este nome nesta organização."] },
      }),
    );

    const result = await updateCondominiumAction(
      makeFormData({ id: CONDO_ID, name: "Bloco A", address: "" }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.name?.[0]).toBe(
      "Já existe um condomínio com este nome nesta organização.",
    );
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});

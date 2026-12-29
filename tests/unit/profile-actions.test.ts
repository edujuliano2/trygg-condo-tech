import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getActionAuthContextMock,
  updateProfileNameMock,
  writeAuditLogMock,
  revalidatePathMock,
  getServerEnvMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  getActionAuthContextMock: vi.fn(),
  updateProfileNameMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getServerEnvMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock("@/server/auth/get-auth-context", () => ({
  getActionAuthContext: getActionAuthContextMock,
}));

vi.mock("@/server/profile/service", () => ({
  updateProfileName: updateProfileNameMock,
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: getServerEnvMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { AppError } from "@/lib/errors";
import {
  changeEmailAction,
  changePasswordAction,
  updateNameAction,
} from "@/app/(app)/perfil/actions";

interface AuthMockOptions {
  signInWithPassword?: ReturnType<typeof vi.fn>;
  updateUser?: ReturnType<typeof vi.fn>;
  userEmail?: string;
}

function setupAuth(options: AuthMockOptions = {}) {
  const signInWithPassword =
    options.signInWithPassword ?? vi.fn().mockResolvedValue({ data: { user: null }, error: null });
  const updateUser =
    options.updateUser ??
    vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });

  const auth = {
    ok: true as const,
    supabase: {
      auth: { signInWithPassword, updateUser },
    },
    context: {
      user: { id: "user-1", email: options.userEmail ?? "atual@example.com" },
      organization: { id: "org-1", name: "Organização A" },
      membership: {
        id: "member-1",
        organization_id: "org-1",
        user_id: "user-1",
        role: "owner" as const,
      },
      role: "owner" as const,
    },
  };

  getActionAuthContextMock.mockResolvedValue(auth);

  return { auth, signInWithPassword, updateUser };
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

const VALID_PASSWORD = {
  currentPassword: "SenhaAtual1",
  newPassword: "NovaSenha1",
  confirmPassword: "NovaSenha1",
};

const VALID_EMAIL_CHANGE = {
  newEmail: "Novo@Example.com",
  currentPassword: "SenhaAtual1",
};

describe("updateNameAction", () => {
  beforeEach(() => {
    getActionAuthContextMock.mockReset();
    updateProfileNameMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    revalidatePathMock.mockReset();
    getServerEnvMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("valida nome no servidor antes de autenticar", async () => {
    const result = await updateNameAction(makeFormData({ full_name: "   " }));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.full_name?.[0]).toBeDefined();
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("retorna UNAUTHENTICATED sem sessão", async () => {
    getActionAuthContextMock.mockResolvedValue({
      ok: false,
      error: new AppError("UNAUTHENTICATED"),
    });

    const result = await updateNameAction(makeFormData({ full_name: "Maria Souza" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Sua sessão expirou. Entre novamente.");
  });

  it("em sucesso atualiza nome, audita e revalida /perfil", async () => {
    const { auth } = setupAuth();
    updateProfileNameMock.mockResolvedValue(true);

    const result = await updateNameAction(makeFormData({ full_name: "  Maria Souza  " }));

    expect(result).toEqual({ ok: true, message: "Nome atualizado com sucesso." });
    expect(updateProfileNameMock).toHaveBeenCalledWith(auth.supabase, "user-1", "Maria Souza");
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "profile.name_updated",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/perfil");
  });

  it("quando nenhuma linha é atualizada retorna erro genérico e captura no Sentry", async () => {
    setupAuth();
    updateProfileNameMock.mockResolvedValue(false);

    const result = await updateNameAction(makeFormData({ full_name: "Maria Souza" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Não foi possível concluir agora. Tente novamente em instantes.");
    expect(writeAuditLogMock).not.toHaveBeenCalled();
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock.mock.calls[0]?.[1]).toMatchObject({
      tags: { feature: "profile", errorCode: "SERVICE_UNAVAILABLE" },
    });
  });

  it("mapeia erro de serviço sem expor detalhes", async () => {
    setupAuth();
    updateProfileNameMock.mockRejectedValue(
      new AppError("FORBIDDEN", { internalMessage: "rls denied" }),
    );

    const result = await updateNameAction(makeFormData({ full_name: "Maria Souza" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Você não tem permissão para esta operação.");
    expect(result.formError).not.toContain("rls denied");
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
  });
});

describe("changePasswordAction", () => {
  beforeEach(() => {
    getActionAuthContextMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    revalidatePathMock.mockReset();
    getServerEnvMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("valida campos e política antes de autenticar", async () => {
    const result = await changePasswordAction(
      makeFormData({ ...VALID_PASSWORD, newPassword: "fraca", confirmPassword: "fraca" }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.newPassword).toBeDefined();
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("retorna campo 'Senha atual incorreta.' quando a reautenticação falha", async () => {
    const { signInWithPassword } = setupAuth({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null },
        error: { code: "invalid_credentials", status: 400, message: "Invalid login credentials" },
      }),
    });

    const result = await changePasswordAction(makeFormData(VALID_PASSWORD));

    expect(result).toEqual({
      ok: false,
      fieldErrors: { currentPassword: ["Senha atual incorreta."] },
    });
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "atual@example.com",
      password: "SenhaAtual1",
    });
    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });

  it("mapeia falha de rede na reautenticação para indisponibilidade", async () => {
    setupAuth({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null },
        error: { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" },
      }),
    });

    const result = await changePasswordAction(makeFormData(VALID_PASSWORD));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe("Não foi possível concluir agora. Tente novamente em instantes.");
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
  });

  it("mapeia senha fraca retornada pelo Auth para o campo nova senha", async () => {
    const { updateUser } = setupAuth({
      updateUser: vi.fn().mockResolvedValue({
        data: { user: null },
        error: { code: "weak_password", status: 422, message: "Password is too weak" },
      }),
    });

    const result = await changePasswordAction(makeFormData(VALID_PASSWORD));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.newPassword?.[0]).toBe(
      "A senha não atende à política de segurança.",
    );
    expect(updateUser).toHaveBeenCalledWith({ password: "NovaSenha1" });
    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });

  it("mapeia same_password antes da mensagem genérica de senha", async () => {
    setupAuth({
      updateUser: vi.fn().mockResolvedValue({
        data: { user: null },
        error: {
          code: "same_password",
          status: 422,
          message: "New password should be different from the old password.",
        },
      }),
    });

    const result = await changePasswordAction(makeFormData(VALID_PASSWORD));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.newPassword?.[0]).toBe(
      "A nova senha deve ser diferente da senha atual.",
    );
  });

  it("em sucesso reautentica, atualiza senha, audita e retorna feedback", async () => {
    const { signInWithPassword, updateUser } = setupAuth();

    const result = await changePasswordAction(makeFormData(VALID_PASSWORD));

    expect(result).toEqual({ ok: true, message: "Senha alterada com sucesso." });
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "atual@example.com",
      password: "SenhaAtual1",
    });
    expect(updateUser).toHaveBeenCalledWith({ password: "NovaSenha1" });
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.password_changed",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
  });
});

describe("changeEmailAction", () => {
  beforeEach(() => {
    getActionAuthContextMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    revalidatePathMock.mockReset();
    getServerEnvMock.mockReset();
    getServerEnvMock.mockReturnValue({ APP_URL: "http://localhost:3000" });
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("valida e-mail e senha antes de autenticar", async () => {
    const result = await changeEmailAction(
      makeFormData({ newEmail: "invalido", currentPassword: "" }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.newEmail).toBeDefined();
    expect(result.fieldErrors?.currentPassword).toBeDefined();
    expect(getActionAuthContextMock).not.toHaveBeenCalled();
  });

  it("rejeita novo e-mail igual ao atual", async () => {
    const { signInWithPassword } = setupAuth();

    const result = await changeEmailAction(
      makeFormData({ newEmail: "ATUAL@example.com", currentPassword: "SenhaAtual1" }),
    );

    expect(result).toEqual({
      ok: false,
      fieldErrors: { newEmail: ["Informe um e-mail diferente do atual."] },
    });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("retorna campo 'Senha atual incorreta.' quando a reautenticação falha", async () => {
    const { updateUser } = setupAuth({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null },
        error: { code: "invalid_credentials", status: 400, message: "Invalid login credentials" },
      }),
    });

    const result = await changeEmailAction(makeFormData(VALID_EMAIL_CHANGE));

    expect(result).toEqual({
      ok: false,
      fieldErrors: { currentPassword: ["Senha atual incorreta."] },
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("mapeia e-mail já utilizado para erro genérico no campo sem expor conta", async () => {
    const { updateUser } = setupAuth({
      updateUser: vi.fn().mockResolvedValue({
        data: { user: null },
        error: {
          code: "email_exists",
          status: 422,
          message: "A user with this email address has already been registered",
        },
      }),
    });

    const result = await changeEmailAction(makeFormData(VALID_EMAIL_CHANGE));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.newEmail?.[0]).toBe("Não foi possível usar este e-mail.");
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });

  it("em sucesso reautentica, solicita alteração com redirect, audita sem e-mail e revalida", async () => {
    const { signInWithPassword, updateUser } = setupAuth();

    const result = await changeEmailAction(makeFormData(VALID_EMAIL_CHANGE));

    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/confirmação/i);
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "atual@example.com",
      password: "SenhaAtual1",
    });
    expect(updateUser).toHaveBeenCalledWith(
      { email: "novo@example.com" },
      { emailRedirectTo: "http://localhost:3000/auth/callback?next=/perfil" },
    );
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "profile.email_change_requested",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
    expect(JSON.stringify(writeAuditLogMock.mock.calls[0]?.[0])).not.toContain("@");
    expect(revalidatePathMock).toHaveBeenCalledWith("/perfil");
  });
});

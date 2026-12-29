import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createSupabaseServerClientMock,
  redirectMock,
  getServerEnvMock,
  writeAuditLogMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  createSupabaseServerClientMock: vi.fn(),
  redirectMock: vi.fn(),
  getServerEnvMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: createSupabaseServerClientMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: getServerEnvMock,
}));

vi.mock("@/server/audit/audit-logger", () => ({
  writeAuditLog: writeAuditLogMock,
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
}));

import { signUpAction } from "@/app/(auth)/cadastro/actions";
import { signInAction } from "@/app/(auth)/login/actions";
import { requestPasswordResetAction } from "@/app/(auth)/recuperar-senha/actions";
import { resetPasswordAction } from "@/app/(auth)/redefinir-senha/actions";
import { signOutAction } from "@/app/(app)/actions";

interface SupabaseMockOptions {
  signInWithPassword?: ReturnType<typeof vi.fn>;
  signUp?: ReturnType<typeof vi.fn>;
  resetPasswordForEmail?: ReturnType<typeof vi.fn>;
  updateUser?: ReturnType<typeof vi.fn>;
  getUser?: ReturnType<typeof vi.fn>;
  signOut?: ReturnType<typeof vi.fn>;
  membershipRow?: { organization_id: string } | null;
}

function setupSupabase(options: SupabaseMockOptions = {}) {
  const membershipMaybeSingle = vi
    .fn()
    .mockResolvedValue({
      data: options.membershipRow ?? { organization_id: "org-1" },
      error: null,
    });
  const membershipLimit = vi.fn(() => ({ maybeSingle: membershipMaybeSingle }));
  const membershipOrder = vi.fn(() => ({ limit: membershipLimit }));
  const membershipEq = vi.fn(() => ({ order: membershipOrder }));
  const membershipSelect = vi.fn(() => ({ eq: membershipEq }));
  const from = vi.fn(() => ({ select: membershipSelect }));

  const supabase = {
    auth: {
      signInWithPassword:
        options.signInWithPassword ??
        vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }),
      signUp:
        options.signUp ??
        vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }),
      resetPasswordForEmail:
        options.resetPasswordForEmail ?? vi.fn().mockResolvedValue({ data: {}, error: null }),
      updateUser:
        options.updateUser ?? vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      getUser:
        options.getUser ??
        vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      signOut: options.signOut ?? vi.fn().mockResolvedValue({ error: null }),
    },
    from,
  };

  createSupabaseServerClientMock.mockResolvedValue(supabase);
  return supabase;
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

const validSignUpValues = {
  full_name: "  Maria Silva  ",
  email: "Maria@Example.com",
  password: "Senha123",
  confirmPassword: "Senha123",
};

describe("signInAction", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    redirectMock.mockReset();
    getServerEnvMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
  });

  it("valida campos no servidor antes de chamar o Supabase", async () => {
    const supabase = setupSupabase();

    const result = await signInAction(makeFormData({ email: "invalido", password: "" }));

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.email).toBeDefined();
    expect(result.fieldErrors?.password).toBeDefined();
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("retorna mensagem genérica para credenciais inválidas (ER-03)", async () => {
    setupSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null, session: null },
        error: { code: "invalid_credentials", status: 400, message: "Invalid login credentials" },
      }),
    });

    const result = await signInAction(
      makeFormData({ email: "user@example.com", password: "WrongPass1" }),
    );

    expect(result).toEqual({ ok: false, formError: "E-mail ou senha inválidos." });
    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });

  it("informa quando o e-mail ainda não foi confirmado", async () => {
    setupSupabase({
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null, session: null },
        error: { code: "email_not_confirmed", status: 400, message: "Email not confirmed" },
      }),
    });

    const result = await signInAction(
      makeFormData({ email: "user@example.com", password: "Senha123" }),
    );

    expect(result.ok).toBe(false);
    expect(result.formError).toMatch(/confirmar seu e-mail/i);
  });

  it("em sucesso registra audit auth.login e redireciona para next sanitizado", async () => {
    setupSupabase({
      signInWithPassword: vi
        .fn()
        .mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      membershipRow: { organization_id: "org-1" },
    });

    await expect(
      signInAction(
        makeFormData({
          email: "user@example.com",
          password: "Senha123",
          next: "/perfil?tab=dados",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/perfil?tab=dados");

    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.login",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
  });

  it("sanitiza next malicioso para /painel", async () => {
    setupSupabase({
      signInWithPassword: vi
        .fn()
        .mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
    });

    await expect(
      signInAction(
        makeFormData({
          email: "user@example.com",
          password: "Senha123",
          next: "https://evil.example",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/painel");
  });
});

describe("signUpAction", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    redirectMock.mockReset();
    getServerEnvMock.mockReset();
    getServerEnvMock.mockReturnValue({
      APP_URL: "http://localhost:3000",
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost:8000",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      SUPABASE_SERVICE_ROLE_KEY: "service",
    });
    writeAuditLogMock.mockReset();
    captureExceptionMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
  });

  it("valida dados no servidor sem chamar o Supabase", async () => {
    const supabase = setupSupabase();

    const result = await signUpAction(
      makeFormData({ ...validSignUpValues, password: "fraca", confirmPassword: "fraca" }),
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors?.password).toBeDefined();
    expect(supabase.auth.signUp).not.toHaveBeenCalled();
  });

  it("trata resposta ofuscada de e-mail existente sem enumeração (ER-01)", async () => {
    setupSupabase({
      signUp: vi.fn().mockResolvedValue({
        data: { user: { id: "fake", identities: [] }, session: null },
        error: null,
      }),
    });

    const result = await signUpAction(makeFormData(validSignUpValues));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe(
      "Não foi possível concluir o cadastro com este e-mail. Se já existir uma conta, use Entrar ou Recuperar senha.",
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("mapeia falha no provisionamento para ER-10 e captura no Sentry", async () => {
    const authError = {
      code: "unexpected_failure",
      status: 500,
      message: "Database error saving new user",
    };
    setupSupabase({
      signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: authError }),
    });

    const result = await signUpAction(makeFormData(validSignUpValues));

    expect(result).toEqual({
      ok: false,
      formError: "Não foi possível concluir o cadastro. Tente novamente.",
    });
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock.mock.calls[0]?.[1]).toMatchObject({
      tags: { feature: "auth", errorCode: "SIGNUP_FAILED" },
    });
  });

  it("em sucesso com confirmação de e-mail redireciona para tela de verificação (V-01)", async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: "user-1", identities: [{ id: "i1" }] }, session: null },
      error: null,
    });
    setupSupabase({ signUp });

    await expect(signUpAction(makeFormData(validSignUpValues))).rejects.toThrow(
      "NEXT_REDIRECT:/cadastro/verifique-email",
    );

    expect(signUp).toHaveBeenCalledWith({
      email: "maria@example.com",
      password: "Senha123",
      options: {
        data: { full_name: "Maria Silva" },
        emailRedirectTo: "http://localhost:3000/auth/callback?next=/painel",
      },
    });
  });

  it("em sucesso com sessão (confirmação desabilitada) redireciona para /painel", async () => {
    setupSupabase({
      signUp: vi.fn().mockResolvedValue({
        data: {
          user: { id: "user-1", identities: [{ id: "i1" }] },
          session: { access_token: "token" },
        },
        error: null,
      }),
    });

    await expect(signUpAction(makeFormData(validSignUpValues))).rejects.toThrow(
      "NEXT_REDIRECT:/painel",
    );
  });
});

describe("requestPasswordResetAction", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    getServerEnvMock.mockReset();
    getServerEnvMock.mockReturnValue({ APP_URL: "http://localhost:3000" });
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    captureExceptionMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("retorna resposta genérica e registra auditoria sem e-mail", async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
    setupSupabase({ resetPasswordForEmail });

    const result = await requestPasswordResetAction(makeFormData({ email: "User@Example.com" }));

    expect(result).toEqual({
      ok: true,
      message: "Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.",
    });
    expect(resetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "http://localhost:3000/auth/callback?next=/redefinir-senha",
    });
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: null,
      organizationId: null,
      action: "auth.password_recovery_requested",
      resourceType: "user",
      resourceId: null,
      metadata: {},
    });
    expect(JSON.stringify(writeAuditLogMock.mock.calls[0]?.[0])).not.toContain("example.com");
  });

  it("em falha do provedor retorna ER-07 e captura no Sentry", async () => {
    setupSupabase({
      resetPasswordForEmail: vi
        .fn()
        .mockResolvedValue({ data: {}, error: { status: 500, message: "email provider down" } }),
    });

    const result = await requestPasswordResetAction(makeFormData({ email: "user@example.com" }));

    expect(result.ok).toBe(false);
    expect(result.formError).toBe(
      "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
    );
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(writeAuditLogMock).not.toHaveBeenCalled();
  });
});

describe("resetPasswordAction", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    redirectMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
  });

  it("sem sessão de recuperação retorna token inválido (ER-06)", async () => {
    const supabase = setupSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
    });

    const result = await resetPasswordAction(
      makeFormData({ password: "NovaSenha1", confirmPassword: "NovaSenha1" }),
    );

    expect(result.ok).toBe(false);
    expect(result.formError).toBe(
      "O link de recuperação é inválido ou expirou. Solicite um novo link.",
    );
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  it("em sucesso atualiza senha, audita e redireciona para /painel", async () => {
    const updateUser = vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    setupSupabase({
      updateUser,
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      membershipRow: { organization_id: "org-1" },
    });

    await expect(
      resetPasswordAction(makeFormData({ password: "NovaSenha1", confirmPassword: "NovaSenha1" })),
    ).rejects.toThrow("NEXT_REDIRECT:/painel");

    expect(updateUser).toHaveBeenCalledWith({ password: "NovaSenha1" });
    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.password_reset_completed",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
  });
});

describe("signOutAction", () => {
  beforeEach(() => {
    createSupabaseServerClientMock.mockReset();
    redirectMock.mockReset();
    writeAuditLogMock.mockReset();
    writeAuditLogMock.mockResolvedValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
    redirectMock.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
  });

  it("registra auth.logout, encerra sessão e redireciona para /login", async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    setupSupabase({
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }),
      membershipRow: { organization_id: "org-1" },
      signOut,
    });

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT:/login");

    expect(writeAuditLogMock).toHaveBeenCalledWith({
      actorUserId: "user-1",
      organizationId: "org-1",
      action: "auth.logout",
      resourceType: "user",
      resourceId: "user-1",
      metadata: {},
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

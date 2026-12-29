import { describe, expect, it } from "vitest";

import {
  AppError,
  ERROR_MESSAGES,
  getSafeErrorMessage,
  mapAuthError,
  mapDatabaseError,
  toActionState,
  toAppError,
} from "@/lib/errors";

describe("AppError", () => {
  it("define mensagem amigável e status padrão por código", () => {
    const error = new AppError("INVALID_CREDENTIALS");
    expect(error.code).toBe("INVALID_CREDENTIALS");
    expect(error.userMessage).toBe("E-mail ou senha inválidos.");
    expect(error.status).toBe(401);
  });

  it("não expõe mensagem interna em toActionState", () => {
    const error = new AppError("SIGNUP_FAILED", {
      internalMessage: "detalhe interno do banco",
      fieldErrors: { email: ["Erro"] },
    });
    const state = toActionState(error);
    expect(state.ok).toBe(false);
    expect(state.formError).toBe(ERROR_MESSAGES.SIGNUP_FAILED);
    expect(state.formError).not.toContain("detalhe interno");
    expect(state.fieldErrors).toEqual({ email: ["Erro"] });
  });

  it("getSafeErrorMessage nunca retorna mensagem crua", () => {
    expect(getSafeErrorMessage(new Error("relation public.secret does not exist"))).toBe(
      ERROR_MESSAGES.GENERIC,
    );
  });
});

describe("mapAuthError", () => {
  it("mapeia credenciais inválidas no login (ER-03)", () => {
    const error = mapAuthError(
      { code: "invalid_credentials", status: 400, message: "Invalid login credentials" },
      "login",
    );
    expect(error.code).toBe("INVALID_CREDENTIALS");
    expect(error.userMessage).toBe("E-mail ou senha inválidos.");
  });

  it("mapeia e-mail não confirmado no login", () => {
    const error = mapAuthError({ code: "email_not_confirmed", status: 400 }, "login");
    expect(error.code).toBe("EMAIL_NOT_CONFIRMED");
    expect(error.userMessage).toMatch(/confirmar seu e-mail/i);
  });

  it("mapeia falha de rede/timeout no login para indisponibilidade (ER-07)", () => {
    const error = mapAuthError(
      { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" },
      "login",
    );
    expect(error.code).toBe("SERVICE_UNAVAILABLE");
    expect(error.userMessage).toBe(ERROR_MESSAGES.GENERIC);
  });

  it("mapeia e-mail já existente no cadastro para mensagem genérica (ER-01)", () => {
    const error = mapAuthError(
      { code: "user_already_exists", status: 422, message: "User already registered" },
      "signup",
    );
    expect(error.code).toBe("SIGNUP_EMAIL_EXISTS");
    expect(error.userMessage).toBe(ERROR_MESSAGES.SIGNUP_EMAIL_EXISTS);
    expect(error.userMessage).not.toMatch(/already registered|user already exists/i);
  });

  it("mapeia senha fraca no cadastro com erro de campo (ER-02)", () => {
    const error = mapAuthError({ code: "weak_password", status: 422 }, "signup");
    expect(error.code).toBe("WEAK_PASSWORD");
    expect(error.fieldErrors?.password?.[0]).toBe(ERROR_MESSAGES.WEAK_PASSWORD);
  });

  it("mapeia falha do trigger de provisionamento no cadastro (ER-10)", () => {
    const error = mapAuthError(
      {
        code: "unexpected_failure",
        status: 500,
        message: "Database error saving new user",
      },
      "signup",
    );
    expect(error.code).toBe("SIGNUP_FAILED");
    expect(error.userMessage).toBe("Não foi possível concluir o cadastro. Tente novamente.");
  });

  it("mapeia erro genérico de envio de recuperação (ER-07)", () => {
    const error = mapAuthError(
      { status: 500, message: "Email provider unavailable" },
      "password_recovery",
    );
    expect(error.code).toBe("EMAIL_SEND_FAILED");
    expect(error.userMessage).toBe(
      "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
    );
  });

  it("mapeia token expirado na redefinição (ER-06)", () => {
    const error = mapAuthError({ code: "otp_expired", status: 403 }, "password_reset");
    expect(error.code).toBe("TOKEN_INVALID");
    expect(error.userMessage).toBe(ERROR_MESSAGES.TOKEN_INVALID);
  });

  it("mapeia nova senha igual à atual", () => {
    const error = mapAuthError({ code: "same_password", status: 422 }, "password_reset");
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.userMessage).toMatch(/diferente da senha atual/i);
  });

  it("dá prioridade a same_password mesmo quando a mensagem contém 'password'", () => {
    const resetError = mapAuthError(
      {
        code: "same_password",
        status: 422,
        message: "New password should be different from the old password.",
      },
      "password_reset",
    );
    expect(resetError.code).toBe("VALIDATION_ERROR");

    const changeError = mapAuthError(
      {
        code: "same_password",
        status: 422,
        message: "New password should be different from the old password.",
      },
      "password_change",
    );
    expect(changeError.code).toBe("VALIDATION_ERROR");
    expect(changeError.fieldErrors?.newPassword?.[0]).toMatch(/diferente da senha atual/i);
  });

  it("mapeia erros de alteração de senha (password_change)", () => {
    const weak = mapAuthError({ code: "weak_password", status: 422 }, "password_change");
    expect(weak.code).toBe("WEAK_PASSWORD");
    expect(weak.fieldErrors?.newPassword?.[0]).toBe(ERROR_MESSAGES.WEAK_PASSWORD);

    const unauthenticated = mapAuthError({ status: 401 }, "password_change");
    expect(unauthenticated.code).toBe("UNAUTHENTICATED");

    const unavailable = mapAuthError({ status: 503 }, "password_change");
    expect(unavailable.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("mapeia erros de alteração de e-mail (email_change)", () => {
    const exists = mapAuthError(
      { code: "email_exists", status: 422, message: "already registered" },
      "email_change",
    );
    expect(exists.code).toBe("VALIDATION_ERROR");
    expect(exists.fieldErrors?.newEmail?.[0]).toBe("Não foi possível usar este e-mail.");

    const invalid = mapAuthError({ code: "email_address_invalid" }, "email_change");
    expect(invalid.fieldErrors?.newEmail?.[0]).toBe(ERROR_MESSAGES.INVALID_EMAIL);

    const unauthenticated = mapAuthError({ status: 401 }, "email_change");
    expect(unauthenticated.code).toBe("UNAUTHENTICATED");
  });

  it("mapeia erro 5xx genérico para indisponibilidade", () => {
    const error = mapAuthError({ status: 503, message: "Service unavailable" }, "generic");
    expect(error.code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("mapDatabaseError / toAppError", () => {
  it("mapeia códigos SQLSTATE relevantes", () => {
    expect(mapDatabaseError({ code: "23505" }).code).toBe("CONFLICT");
    expect(mapDatabaseError({ code: "42501" }).code).toBe("FORBIDDEN");
    expect(mapDatabaseError({ code: "23514" }).code).toBe("VALIDATION_ERROR");
    expect(
      mapDatabaseError({ code: "42501", message: "permission denied for table" }).userMessage,
    ).toBe(ERROR_MESSAGES.ROLE_DENIED);
  });

  it("preserva AppError existente e converte erro desconhecido", () => {
    const original = new AppError("NOT_FOUND");
    expect(toAppError(original)).toBe(original);
    expect(toAppError("erro solto").code).toBe("UNKNOWN");
  });
});

import { describe, expect, it } from "vitest";

import {
  requestPasswordResetSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import { fieldErrorsFromZod } from "@/lib/validation/helpers";

const validSignUp = {
  full_name: "  Maria Silva  ",
  email: "  Maria@Example.COM ",
  password: "Senha123",
  confirmPassword: "Senha123",
};

describe("signUpSchema", () => {
  it("normaliza full_name e email em cadastro válido", () => {
    const result = signUpSchema.safeParse(validSignUp);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.full_name).toBe("Maria Silva");
      expect(result.data.email).toBe("maria@example.com");
    }
  });

  it("rejeita e-mail inválido", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, email: "invalido" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).email?.[0]).toMatch(/e-mail válido/i);
    }
  });

  it.each([
    ["Senha1", /mínimo 8/i],
    ["senha123", /letra maiúscula/i],
    ["SENHA123", /letra minúscula/i],
    ["SenhaForte", /número/i],
  ])("rejeita senha fora da política (%s)", (password, message) => {
    const result = signUpSchema.safeParse({
      ...validSignUp,
      password,
      confirmPassword: password,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = fieldErrorsFromZod(result.error).password?.join(" ") ?? "";
      expect(messages).toMatch(message);
    }
  });

  it("rejeita confirmação de senha diferente", () => {
    const result = signUpSchema.safeParse({
      ...validSignUp,
      confirmPassword: "Senha124",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).confirmPassword?.[0]).toBe(
        "As senhas não coincidem.",
      );
    }
  });

  it("rejeita senha igual ao e-mail", () => {
    const email = "Senha123@Example.com";
    const result = signUpSchema.safeParse({
      full_name: "Maria Silva",
      email,
      password: "Senha123@Example.com",
      confirmPassword: "Senha123@Example.com",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).password?.join(" ")).toMatch(/igual ao e-mail/i);
    }
  });

  it("rejeita senha igual ao nome", () => {
    const result = signUpSchema.safeParse({
      full_name: "Senha123",
      email: "maria@example.com",
      password: "Senha123",
      confirmPassword: "Senha123",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).password?.join(" ")).toMatch(/igual ao nome/i);
    }
  });

  it("valida limites do nome completo", () => {
    expect(signUpSchema.safeParse({ ...validSignUp, full_name: "   " }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...validSignUp, full_name: "a".repeat(151) }).success).toBe(
      false,
    );
    expect(signUpSchema.safeParse({ ...validSignUp, full_name: "a".repeat(150) }).success).toBe(
      true,
    );
  });
});

describe("signInSchema", () => {
  it("aceita credenciais com formato válido", () => {
    const result = signInSchema.safeParse({ email: "User@Example.com", password: "x" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("user@example.com");
    }
  });

  it("exige senha não vazia e e-mail válido", () => {
    expect(signInSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "x", password: "abc" }).success).toBe(false);
  });
});

describe("requestPasswordResetSchema", () => {
  it("valida e-mail", () => {
    expect(requestPasswordResetSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
    expect(requestPasswordResetSchema.safeParse({ email: "invalido" }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("valida política e confirmação", () => {
    expect(
      resetPasswordSchema.safeParse({ password: "NovaSenha1", confirmPassword: "NovaSenha1" })
        .success,
    ).toBe(true);

    const mismatch = resetPasswordSchema.safeParse({
      password: "NovaSenha1",
      confirmPassword: "OutraSenha1",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(fieldErrorsFromZod(mismatch.error).confirmPassword?.[0]).toBe(
        "As senhas não coincidem.",
      );
    }

    expect(
      resetPasswordSchema.safeParse({ password: "fraca", confirmPassword: "fraca" }).success,
    ).toBe(false);
  });
});

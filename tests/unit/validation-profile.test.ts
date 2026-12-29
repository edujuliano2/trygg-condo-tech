import { describe, expect, it } from "vitest";

import {
  changeEmailSchema,
  changePasswordSchema,
  updateNameSchema,
} from "@/lib/validation/profile";
import { fieldErrorsFromZod } from "@/lib/validation/helpers";

describe("updateNameSchema", () => {
  it("normaliza nome válido com trim", () => {
    const result = updateNameSchema.safeParse({ full_name: "  Maria Silva  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.full_name).toBe("Maria Silva");
    }
  });

  it("rejeita nome vazio ou acima de 150 caracteres", () => {
    const empty = updateNameSchema.safeParse({ full_name: "   " });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      expect(fieldErrorsFromZod(empty.error).full_name?.[0]).toMatch(/nome completo/i);
    }

    expect(updateNameSchema.safeParse({ full_name: "a".repeat(151) }).success).toBe(false);
    expect(updateNameSchema.safeParse({ full_name: "a".repeat(150) }).success).toBe(true);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "Antiga123",
    newPassword: "NovaSenha1",
    confirmPassword: "NovaSenha1",
  };

  it("aceita dados válidos", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("exige senha atual", () => {
    const result = changePasswordSchema.safeParse({ ...valid, currentPassword: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).currentPassword?.[0]).toBe(
        "Informe sua senha atual.",
      );
    }
  });

  it("aplica a política de senha V-02 à nova senha", () => {
    const result = changePasswordSchema.safeParse({
      ...valid,
      newPassword: "senha123",
      confirmPassword: "senha123",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).newPassword?.join(" ")).toMatch(/letra maiúscula/i);
    }
  });

  it("rejeita confirmação diferente", () => {
    const result = changePasswordSchema.safeParse({ ...valid, confirmPassword: "NovaSenha2" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).confirmPassword?.[0]).toBe(
        "As senhas não coincidem.",
      );
    }
  });

  it("rejeita nova senha igual à atual", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "NovaSenha1",
      newPassword: "NovaSenha1",
      confirmPassword: "NovaSenha1",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).newPassword?.[0]).toBe(
        "A nova senha deve ser diferente da senha atual.",
      );
    }
  });
});

describe("changeEmailSchema", () => {
  it("normaliza e valida e-mail e senha atual", () => {
    const valid = changeEmailSchema.safeParse({
      newEmail: "  Novo@Example.COM ",
      currentPassword: "Senha123",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.newEmail).toBe("novo@example.com");
    }

    expect(
      changeEmailSchema.safeParse({ newEmail: "invalido", currentPassword: "Senha123" }).success,
    ).toBe(false);
    const missingPassword = changeEmailSchema.safeParse({
      newEmail: "novo@example.com",
      currentPassword: "",
    });
    expect(missingPassword.success).toBe(false);
    if (!missingPassword.success) {
      expect(fieldErrorsFromZod(missingPassword.error).currentPassword?.[0]).toBe(
        "Informe sua senha atual.",
      );
    }
  });
});

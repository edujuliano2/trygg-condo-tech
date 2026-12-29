import { describe, expect, it } from "vitest";

import {
  CONDOMINIUM_DUPLICATE_NAME_MESSAGE,
  condominiumIdSchema,
  condominiumSchema,
  normalizeCondominiumAddress,
  updateCondominiumSchema,
} from "@/lib/validation/condominium";
import { fieldErrorsFromZod } from "@/lib/validation/helpers";

describe("condominiumSchema", () => {
  it("normaliza nome e endereço válidos", () => {
    const result = condominiumSchema.safeParse({
      name: "  Residencial Bloco A  ",
      address: "  Rua Um, 100  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: "Residencial Bloco A",
        address: "Rua Um, 100",
      });
    }
  });

  it("aceita endereço vazio (opcional)", () => {
    const result = condominiumSchema.safeParse({ name: "Bloco A", address: "" });
    expect(result.success).toBe(true);
  });

  it("rejeita nome vazio/whitespace com erro de campo", () => {
    const result = condominiumSchema.safeParse({ name: "   ", address: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).name?.[0]).toBe("Informe o nome do condomínio.");
    }
  });

  it("respeita os limites de 150 (nome) e 500 (endereço)", () => {
    expect(
      condominiumSchema.safeParse({ name: "a".repeat(150), address: "b".repeat(500) }).success,
    ).toBe(true);
    expect(condominiumSchema.safeParse({ name: "a".repeat(151), address: "" }).success).toBe(false);
    expect(condominiumSchema.safeParse({ name: "Bloco A", address: "b".repeat(501) }).success).toBe(
      false,
    );
  });
});

describe("normalizeCondominiumAddress", () => {
  it("converte vazio/whitespace em null e mantém texto válido", () => {
    expect(normalizeCondominiumAddress("")).toBeNull();
    expect(normalizeCondominiumAddress("   ")).toBeNull();
    expect(normalizeCondominiumAddress(null)).toBeNull();
    expect(normalizeCondominiumAddress(undefined)).toBeNull();
    expect(normalizeCondominiumAddress("  Rua A, 1  ")).toBe("Rua A, 1");
  });
});

describe("condominiumIdSchema / updateCondominiumSchema", () => {
  it("valida UUID e rejeita id inválido", () => {
    expect(condominiumIdSchema.safeParse("11111111-1111-4111-8111-111111111111").success).toBe(
      true,
    );

    const invalid = condominiumIdSchema.safeParse("nao-e-uuid");
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(fieldErrorsFromZod(invalid.error)._form?.[0] ?? invalid.error.issues[0]?.message).toBe(
        "Condomínio inválido.",
      );
    }
  });

  it("inclui id no schema de atualização", () => {
    const result = updateCondominiumSchema.safeParse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Bloco A",
      address: "",
    });
    expect(result.success).toBe(true);
  });

  it("expõe mensagem padronizada de duplicidade", () => {
    expect(CONDOMINIUM_DUPLICATE_NAME_MESSAGE).toBe(
      "Já existe um condomínio com este nome nesta organização.",
    );
  });
});

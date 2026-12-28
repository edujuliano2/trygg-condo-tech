import { describe, expect, it } from "vitest";

import { cn, safeRedirectPath } from "@/lib/utils";

describe("cn", () => {
  it("combina classes e resolve conflitos do Tailwind", () => {
    expect(cn("px-2", "px-4", "text-sm")).toBe("px-4 text-sm");
  });

  it("ignora valores falsy", () => {
    expect(cn("base", false && "nao", undefined, null, "extra")).toBe("base extra");
  });
});

describe("safeRedirectPath", () => {
  it("aceita caminhos relativos válidos", () => {
    expect(safeRedirectPath("/painel")).toBe("/painel");
    expect(safeRedirectPath("/condominios/123?tab=dados")).toBe("/condominios/123?tab=dados");
    expect(safeRedirectPath("  /perfil  ")).toBe("/perfil");
  });

  it("rejeita URLs absolutas e protocol-relative", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/painel");
    expect(safeRedirectPath("//evil.example")).toBe("/painel");
    expect(safeRedirectPath("http://localhost:3000/painel")).toBe("/painel");
  });

  it("rejeita barras invertidas", () => {
    expect(safeRedirectPath("/\\evil.example")).toBe("/painel");
    expect(safeRedirectPath("\\\\evil.example")).toBe("/painel");
  });

  it("rejeita caminhos que não iniciam com barra", () => {
    expect(safeRedirectPath("painel")).toBe("/painel");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/painel");
  });

  it("rejeita caracteres de controle", () => {
    expect(safeRedirectPath("/painel\nlocation:https://evil.example")).toBe("/painel");
    expect(safeRedirectPath("/pa\u0000inel")).toBe("/painel");
  });

  it("usa fallback para valores vazios, nulos ou muito longos", () => {
    expect(safeRedirectPath(undefined)).toBe("/painel");
    expect(safeRedirectPath(null)).toBe("/painel");
    expect(safeRedirectPath("")).toBe("/painel");
    expect(safeRedirectPath("   ")).toBe("/painel");
    expect(safeRedirectPath(`/${"a".repeat(3000)}`)).toBe("/painel");
    expect(safeRedirectPath("https://evil.example", "/login")).toBe("/login");
  });
});

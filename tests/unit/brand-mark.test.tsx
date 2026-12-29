import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BrandMark } from "@/components/brand/brand-mark";
import { BRAND, ORG_THEME_ATTRIBUTE } from "@/lib/brand";

describe("marca da plataforma", () => {
  it("centraliza nome, short name, empresa e atributo de tema por organização", () => {
    expect(BRAND.productName).toBe("Síndico Assistente IA");
    expect(BRAND.shortName).toBe("Síndico IA");
    expect(BRAND.companyName).toBe("Trygg Condo Tech");
    expect(BRAND.description.length).toBeGreaterThan(20);
    expect(ORG_THEME_ATTRIBUTE).toBe("data-org-theme");
  });

  it("BrandMark completo exibe wordmark e monograma decorativo", () => {
    const { container } = render(<BrandMark />);

    expect(screen.getByText("Síndico Assistente IA")).toBeInTheDocument();
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("data-slot", "brand-glyph");
  });

  it("BrandMark compact exibe monograma acessível com nome em sr-only", () => {
    const { container } = render(<BrandMark variant="compact" />);

    expect(screen.getByText("Síndico Assistente IA")).toHaveClass("sr-only");
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("role", "img");
    expect(svg).toHaveAttribute("aria-label", "Síndico Assistente IA");
  });

  it("BrandMark aplica variantes de tamanho", () => {
    const { container, rerender } = render(<BrandMark size="sm" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("size-7");

    rerender(<BrandMark size="lg" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("size-10");
    expect(
      container.querySelector('[data-slot="brand-wordmark"]')?.getAttribute("class"),
    ).toContain("text-base");
  });
});

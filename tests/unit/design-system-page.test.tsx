import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

import DesignSystemPage from "@/app/(app)/design-system/page";

describe("página /design-system", () => {
  it("renderiza tokens, componentes e marca reais sem erros", () => {
    render(<DesignSystemPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Design System" })).toBeInTheDocument();
    expect(screen.getByText("Cores e tokens semânticos")).toBeInTheDocument();
    expect(screen.getByText("Tipografia")).toBeInTheDocument();
    expect(screen.getByText("Botões")).toBeInTheDocument();
    expect(screen.getByText("Badges (selos)")).toBeInTheDocument();
    expect(screen.getByText("Formulários")).toBeInTheDocument();
    expect(screen.getByText("Entrada por voz (VoiceInput)")).toBeInTheDocument();
    expect(screen.getByText("Alertas e estados")).toBeInTheDocument();
    expect(screen.getByText("Tabela")).toBeInTheDocument();
    expect(screen.getByText("Marca")).toBeInTheDocument();
    expect(screen.getAllByText("Síndico Assistente IA").length).toBeGreaterThan(0);
  });
});

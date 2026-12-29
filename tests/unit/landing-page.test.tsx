import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "@/app/page";

describe("landing page", () => {
  it("apresenta a marca, recursos e ações para entrar ou criar conta", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Síndico Assistente IA: controle e inteligência para síndicos profissionais/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Entrar" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /Criar conta/ }).length).toBeGreaterThan(0);
    expect(screen.getByText("Condomínios organizados")).toBeInTheDocument();
    expect(screen.getByText("Documentos pesquisáveis")).toBeInTheDocument();
    expect(screen.getByText("Assistente de IA com fontes")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Acessar conta" })).toBeInTheDocument();
  });
});

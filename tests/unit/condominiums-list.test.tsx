import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { CondominiumSearchList } from "@/components/condominiums/condominium-search-list";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("CondominiumSearchList", () => {
  const condominiums = [
    {
      id: CONDO,
      name: "Residencial Alfa",
      address: "Rua das Flores, 100",
      updated_at: "2026-12-29T12:00:00Z",
    },
    {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      name: "Edifício Central",
      address: null,
      updated_at: "2026-12-28T12:00:00Z",
    },
  ];

  it("busca por nome/endereço ignorando acentos e atualiza a contagem", async () => {
    const user = userEvent.setup();
    render(<CondominiumSearchList condominiums={condominiums} />);

    expect(screen.getByText("2 de 2 condomínio(s)")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Buscar condomínios"), "edificio");
    expect(screen.getByText("1 de 2 condomínio(s)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edifício Central/ })).toHaveAttribute(
      "href",
      "/condominios/cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    );
    expect(screen.queryByText("Residencial Alfa")).toBeNull();

    await user.clear(screen.getByLabelText("Buscar condomínios"));
    await user.type(screen.getByLabelText("Buscar condomínios"), "inexistente");
    expect(screen.getByText("0 de 2 condomínio(s)")).toBeInTheDocument();
    expect(screen.getByText(/Nenhum condomínio encontrado/)).toBeInTheDocument();
  });
});

describe("CondominiumContextHeader", () => {
  it("exibe navegação contextual com aba ativa acessível", () => {
    render(
      <CondominiumContextHeader
        condominiumId={CONDO}
        condominiumName="Residencial Alfa"
        active="documents"
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Residencial Alfa" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Documentos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Visão geral" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}`,
    );
    expect(screen.getByRole("link", { name: "Comunicados" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/comunicados`,
    );
    expect(screen.getByRole("link", { name: "Atas e reuniões" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/atas`,
    );
    expect(screen.getByRole("link", { name: "Tarefas" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/tarefas`,
    );
    expect(screen.getByRole("link", { name: "Assistente IA" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/assistente`,
    );
  });
});

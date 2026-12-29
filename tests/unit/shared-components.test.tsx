import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FormField } from "@/components/shared/form-field";
import { DataList, ListRow } from "@/components/shared/list-row";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Input } from "@/components/ui/input";

describe("PageHeader", () => {
  it("renderiza título display, descrição, breadcrumb e ações", () => {
    render(
      <PageHeader
        title="Documentos"
        description="Documentos do condomínio"
        breadcrumb={<span>Condomínios / Bloco A</span>}
        actions={<button type="button">Enviar</button>}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Documentos" })).toBeInTheDocument();
    expect(screen.getByText("Documentos do condomínio")).toBeInTheDocument();
    expect(screen.getByText("Condomínios / Bloco A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeInTheDocument();
  });
});

describe("FormField", () => {
  it("associa label, injeta aria-describedby/aria-invalid e exibe erro", () => {
    render(
      <FormField id="campo-nome" label="Nome" error="Informe seu nome." required>
        <Input placeholder="Digite" />
      </FormField>,
    );

    const input = screen.getByLabelText(/Nome/);
    expect(input).toHaveAttribute("id", "campo-nome");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "campo-nome-error");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Informe seu nome.");
  });

  it("exibe hint quando não há erro", () => {
    render(
      <FormField id="campo-email" label="E-mail" hint="Use seu e-mail corporativo.">
        <Input type="email" />
      </FormField>,
    );

    const input = screen.getByLabelText("E-mail");
    expect(input).toHaveAttribute("aria-describedby", "campo-email-hint");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.getByText("Use seu e-mail corporativo.")).toBeInTheDocument();
  });
});

describe("EmptyState e ErrorState", () => {
  it("EmptyState exibe título, descrição e ação", () => {
    render(
      <EmptyState
        title="Nenhum documento"
        description="Envie o primeiro documento."
        action={<button type="button">Enviar</button>}
      />,
    );

    expect(screen.getByRole("heading", { name: "Nenhum documento" })).toBeInTheDocument();
    expect(screen.getByText("Envie o primeiro documento.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeInTheDocument();
  });

  it("ErrorState usa link de retry e aceita ação por callback", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <div>
        <ErrorState retryHref="/design-system" retryLabel="Recarregar" />
        <ErrorState title="Falhou" onRetry={onRetry} />
      </div>,
    );

    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Recarregar" })).toHaveAttribute(
      "href",
      "/design-system",
    );
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ListRow e DataList", () => {
  it("ListRow com href vira link e exibe título/descrição/meta/trailing", () => {
    render(
      <ListRow
        title="Contrato"
        description="Descrição"
        meta="PDF • 1 MB"
        trailing={<span>Indexado</span>}
        href="/condominios/1/documentos/2"
      />,
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/condominios/1/documentos/2");
    expect(screen.getByText("Contrato")).toBeInTheDocument();
    expect(screen.getByText("Descrição")).toBeInTheDocument();
    expect(screen.getByText("PDF • 1 MB")).toBeInTheDocument();
    expect(screen.getByText("Indexado")).toBeInTheDocument();
  });

  it("ListRow sem href não é link", () => {
    render(<ListRow title="Item simples" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Item simples")).toBeInTheDocument();
  });

  it("DataList renderiza pares rótulo/valor", () => {
    render(
      <DataList
        items={[
          { label: "Tipo", value: "PDF" },
          { label: "Status", value: "Indexado" },
        ]}
      />,
    );

    expect(screen.getByText("Tipo")).toBeInTheDocument();
    expect(screen.getByText("PDF")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.getByText("Indexado")).toBeInTheDocument();
  });
});

describe("StatCard e SectionCard", () => {
  it("StatCard exibe rótulo, valor, tendência e dica", () => {
    render(
      <StatCard
        label="Documentos"
        value="12"
        hint="Total no condomínio"
        trend="up"
        trendLabel="+2 nesta semana"
      />,
    );

    expect(screen.getByText("Documentos")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("+2 nesta semana")).toBeInTheDocument();
    expect(screen.getByText("Total no condomínio")).toBeInTheDocument();
    expect(screen.getByText("12").className).toContain("font-display");
  });

  it("SectionCard exibe título, descrição, ação, conteúdo e footer", () => {
    render(
      <SectionCard
        title="Seção"
        description="Descrição da seção"
        action={<button type="button">Ação</button>}
        footer={<span>Rodapé</span>}
      >
        <p>Conteúdo</p>
      </SectionCard>,
    );

    expect(screen.getByText("Seção")).toBeInTheDocument();
    expect(screen.getByText("Descrição da seção")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ação" })).toBeInTheDocument();
    expect(screen.getByText("Conteúdo")).toBeInTheDocument();
    expect(screen.getByText("Rodapé")).toBeInTheDocument();
  });
});

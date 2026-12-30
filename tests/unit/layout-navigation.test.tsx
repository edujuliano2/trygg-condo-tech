import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { pathnameMock } = vi.hoisted(() => ({ pathnameMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock(),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/app/(app)/actions", () => ({
  signOutAction: vi.fn(),
}));

import { AppShell } from "@/components/layout/app-shell";
import {
  buildNavigationSections,
  isNavHrefActive,
  resolveCondominiumIdFromPath,
} from "@/components/layout/navigation";
import { SidebarNavigation } from "@/components/layout/sidebar-navigation";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("navegação do shell", () => {
  it("extrai o condomínio apenas de caminhos com UUID válido", () => {
    expect(resolveCondominiumIdFromPath(`/condominios/${CONDO}/documentos`)).toBe(CONDO);
    expect(resolveCondominiumIdFromPath("/condominios/novo")).toBeNull();
    expect(resolveCondominiumIdFromPath("/painel")).toBeNull();
  });

  it("marca itens ativos conforme a rota", () => {
    expect(isNavHrefActive("/painel", "/painel")).toBe(true);
    expect(isNavHrefActive("/condominios", "/condominios")).toBe(true);
    expect(isNavHrefActive("/condominios/novo", "/condominios")).toBe(true);
    expect(isNavHrefActive(`/condominios/${CONDO}/documentos`, "/condominios")).toBe(false);
    expect(isNavHrefActive("/perfil", "/painel")).toBe(false);
  });

  it("mantém itens sem funcionalidade como Em breve e Documentos/Comunicados/Atas/Tarefas/Assistente contextuais", () => {
    const semCondominio = buildNavigationSections(null);
    const itens = semCondominio.flatMap((section) => section.items);
    const documents = itens.find((item) => item.key === "documents");
    const announcements = itens.find((item) => item.key === "announcements");
    const minutes = itens.find((item) => item.key === "minutes");
    const tasks = itens.find((item) => item.key === "tasks");
    const assistant = itens.find((item) => item.key === "assistant");
    const activity = itens.find((item) => item.key === "activity");

    expect(documents?.state).toBe("disabled-context");
    expect(announcements?.state).toBe("disabled-context");
    expect(announcements?.href).toBeUndefined();
    expect(minutes?.state).toBe("disabled-context");
    expect(minutes?.href).toBeUndefined();
    expect(tasks?.state).toBe("disabled-context");
    expect(tasks?.href).toBeUndefined();
    expect(assistant?.state).toBe("disabled-context");
    expect(activity?.state).toBe("soon");
    expect(activity?.href).toBeUndefined();

    const comCondominio = buildNavigationSections(CONDO);
    const itensComCondominio = comCondominio.flatMap((section) => section.items);
    expect(itensComCondominio.find((item) => item.key === "documents")?.href).toBe(
      `/condominios/${CONDO}/documentos`,
    );
    expect(itensComCondominio.find((item) => item.key === "announcements")?.href).toBe(
      `/condominios/${CONDO}/comunicados`,
    );
    expect(itensComCondominio.find((item) => item.key === "minutes")?.href).toBe(
      `/condominios/${CONDO}/atas`,
    );
    expect(itensComCondominio.find((item) => item.key === "tasks")?.href).toBe(
      `/condominios/${CONDO}/tarefas`,
    );
    expect(itensComCondominio.find((item) => item.key === "assistant")?.href).toBe(
      `/condominios/${CONDO}/assistente`,
    );
  });

  it("renderiza aria-current no item ativo, Em breve desabilitado e sem link", () => {
    pathnameMock.mockReturnValue("/painel");
    const sections = buildNavigationSections(CONDO);

    render(<SidebarNavigation pathname="/painel" sections={sections} />);

    const painel = screen.getByRole("link", { name: "Painel" });
    expect(painel).toHaveAttribute("aria-current", "page");
    expect(painel).toHaveAttribute("href", "/painel");

    const emBreve = screen.getByText("Central de atividades");
    const item = emBreve.closest("[aria-disabled='true']");
    expect(item).not.toBeNull();
    expect(item).toHaveAttribute("title", "Em breve");
    expect(screen.queryByRole("link", { name: /Central de atividades/ })).toBeNull();

    expect(screen.getByRole("link", { name: "Documentos" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos`,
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

  it("explica itens contextuais desabilitados apenas via tooltip acessível", () => {
    render(<SidebarNavigation pathname="/painel" sections={buildNavigationSections(null)} />);

    const documents = screen.getByText("Documentos").closest("[aria-disabled='true']");
    expect(documents).toHaveAttribute("title", "Selecione um condomínio para acessar");
    expect(screen.queryByText("Escolha um condomínio")).toBeNull();
    expect(screen.queryByRole("link", { name: "Documentos" })).toBeNull();
  });
});

describe("AppShell", () => {
  it("renderiza skip-link, marca, seletor de condomínio e navegação inferior", () => {
    pathnameMock.mockReturnValue("/painel");

    render(
      <AppShell
        organizationName="Organização Teste"
        role="owner"
        userEmail="sindico@example.com"
        userName="Síndico Teste"
        condominiums={[{ id: CONDO, name: "Residencial Alfa" }]}
      >
        <main id="conteudo">Conteúdo</main>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Pular para o conteúdo" })).toHaveAttribute(
      "href",
      "#conteudo-principal",
    );
    expect(screen.getAllByText("Síndico Assistente IA").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Selecionar condomínio" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menu do usuário" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir navegação" })).toBeInTheDocument();

    const bottomNav = screen.getByRole("navigation", { name: "Navegação inferior" });
    expect(bottomNav).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Painel" }).length).toBeGreaterThan(0);
    const assistenteDesabilitado = screen
      .getAllByText("Assistente")
      .map((node) => node.closest("[aria-disabled='true']"))
      .find(Boolean);
    expect(assistenteDesabilitado).not.toBeNull();
  });

  it("habilita o assistente na navegação inferior quando há condomínio no caminho", () => {
    pathnameMock.mockReturnValue(`/condominios/${CONDO}/documentos`);

    render(
      <AppShell
        organizationName="Organização Teste"
        role="member"
        userEmail="sindico@example.com"
        condominiums={[{ id: CONDO, name: "Residencial Alfa" }]}
      >
        <main id="conteudo">Conteúdo</main>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Assistente" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/assistente`,
    );
  });
});

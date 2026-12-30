import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/comunicados/actions", () => ({
  generateAnnouncementAction: vi.fn(),
  saveAnnouncementDraftAction: vi.fn(),
  startAnnouncementRevisionAction: vi.fn(),
  approveAnnouncementAction: vi.fn(),
  deleteAnnouncementAction: vi.fn(),
}));

import { AnnouncementApprovedActions } from "@/components/announcements/announcement-approved-actions";
import { AnnouncementVersionHistory } from "@/components/announcements/announcement-version-history";
import { ApproveAnnouncementDialog } from "@/components/announcements/approve-announcement-dialog";
import { CopyAnnouncementButton } from "@/components/announcements/copy-announcement-button";

const CONDO = "11111111-1111-4111-8111-111111111111";
const ANN = "22222222-2222-4222-8222-222222222222";

const versions = [
  {
    id: "v2",
    announcement_id: ANN,
    condominium_id: CONDO,
    organization_id: "org-1",
    version_number: 2,
    title: "Título 2",
    subject: "Avisos de manutenção",
    body: "Corpo 2",
    status: "draft" as const,
    origin: "ai_generation" as const,
    solicitation: "Solicitação",
    sources: [],
    gaps: ["data"],
    flags: {},
    provider: "openai",
    model: "gpt-4o-mini",
    input_tokens: 1,
    output_tokens: 2,
    duration_ms: 3,
    author_id: "user-1",
    author_name: "Síndico Teste",
    updated_by: null,
    updated_by_name: null,
    created_at: "2026-12-30T10:00:00Z",
    updated_at: "2026-12-30T10:00:00Z",
  },
  {
    id: "v1",
    announcement_id: ANN,
    condominium_id: CONDO,
    organization_id: "org-1",
    version_number: 1,
    title: "Título 1",
    subject: "Avisos de manutenção",
    body: "Corpo 1",
    status: "approved" as const,
    origin: "manual_edit" as const,
    solicitation: "Solicitação",
    sources: [
      {
        index: 1,
        document_id: "doc-1",
        document_title: "Doc",
        page_number: 1,
        chunk_index: 0,
        excerpt: "trecho",
      },
    ],
    gaps: [],
    flags: {},
    provider: null,
    model: null,
    input_tokens: null,
    output_tokens: null,
    duration_ms: null,
    author_id: "user-1",
    author_name: "Síndico Teste",
    updated_by: null,
    updated_by_name: null,
    created_at: "2026-12-29T10:00:00Z",
    updated_at: "2026-12-29T10:00:00Z",
  },
];

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn(async () => undefined) },
    configurable: true,
  });
});

describe("componentes E3 de comunicados", () => {
  it("copia o texto e exibe feedback acessível", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<CopyAnnouncementButton text={"Título\n\nCorpo"} />);

    await user.click(screen.getByRole("button", { name: "Copiar texto" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/copiado/i);
    expect(writeText).toHaveBeenCalledWith("Título\n\nCorpo");
  });

  it("mostra erro amigável quando a cópia falha", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
      configurable: true,
    });

    render(<CopyAnnouncementButton text="Texto" />);
    await user.click(screen.getByRole("button", { name: "Copiar texto" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/copie manualmente/i);
  });

  it("lista versões com status, origem, autoria e links para consulta", () => {
    render(
      <AnnouncementVersionHistory
        condominiumId={CONDO}
        announcementId={ANN}
        versions={versions}
        currentVersionNumber={2}
        selectedVersionNumber={2}
      />,
    );

    const current = screen.getByRole("link", { name: "Versão 2 (atual)" });
    expect(current).toHaveAttribute("href", `/condominios/${CONDO}/comunicados/${ANN}`);
    expect(current).toHaveAttribute("aria-current", "page");
    const older = screen.getByRole("link", { name: "Versão 1" });
    expect(older).toHaveAttribute("href", `/condominios/${CONDO}/comunicados/${ANN}?versao=1`);
    expect(screen.getAllByText(/Síndico Teste/).length).toBe(2);
    expect(screen.getAllByText(/Gerado por IA|Edição manual/).length).toBeGreaterThanOrEqual(2);
  });

  it("exibe ações de comunicado aprovado (copiar, imprimir, editar e excluir)", () => {
    render(
      <AnnouncementApprovedActions
        condominiumId={CONDO}
        announcementId={ANN}
        expectedLockVersion={3}
        announcementTitle="Aviso"
        copyText="Aviso\n\nCorpo"
      />,
    );

    expect(screen.getByRole("button", { name: "Copiar texto" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Imprimir \/ Salvar em PDF/ })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/comunicados/${ANN}/imprimir`,
    );
    expect(screen.getByRole("button", { name: "Editar comunicado" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir comunicado" })).toBeInTheDocument();
  });

  it("exibe diálogo de aprovação explícita", () => {
    render(
      <ApproveAnnouncementDialog
        condominiumId={CONDO}
        announcementId={ANN}
        expectedLockVersion={2}
        announcementTitle="Aviso"
      />,
    );

    expect(screen.getByRole("button", { name: "Aprovar comunicado" })).toBeInTheDocument();
  });
});

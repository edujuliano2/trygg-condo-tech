import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { retryActionMock, refreshMock } = vi.hoisted(() => ({
  retryActionMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/documentos/actions", () => ({
  retryDocumentIndexingAction: retryActionMock,
  deleteDocumentAction: vi.fn(),
  prepareDocumentUploadAction: vi.fn(),
  confirmDocumentUploadAction: vi.fn(),
  prepareDocumentReplaceAction: vi.fn(),
  confirmDocumentReplaceAction: vi.fn(),
  requestDocumentDownloadAction: vi.fn(),
}));

import { DocumentIndexingPanel } from "@/components/documents/document-indexing-panel";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const baseProps = {
  condominiumId: CONDO,
  documentId: DOC,
  mimeType: "application/pdf",
  indexingStatus: "failed",
  indexingError: "extraction_failed",
  indexingStartedAt: null,
  indexedAt: null,
};

beforeEach(() => {
  retryActionMock.mockReset();
  refreshMock.mockReset();
});

describe("DocumentIndexingPanel", () => {
  it("exibe falha com mensagem amigável e permite nova tentativa", async () => {
    const user = userEvent.setup();
    retryActionMock.mockResolvedValue({ ok: true, message: "Indexação solicitada." });

    render(<DocumentIndexingPanel {...baseProps} />);

    expect(screen.getByText("Falha na indexação")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Não foi possível ler o conteúdo/);

    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    await waitFor(() => expect(retryActionMock).toHaveBeenCalledTimes(1));
    const formData = retryActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("documentId")).toBe(DOC);
    expect(await screen.findByText("Indexação solicitada.")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("exibe erro da ação de retry sem chamar refresh", async () => {
    const user = userEvent.setup();
    retryActionMock.mockResolvedValue({
      ok: false,
      formError: "Documento não encontrado.",
    });

    render(<DocumentIndexingPanel {...baseProps} />);
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByText("Documento não encontrado.")).toBeInTheDocument();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("exibe estado indexado sem botão de retry", () => {
    render(
      <DocumentIndexingPanel
        {...baseProps}
        indexingStatus="indexed"
        indexingError={null}
        indexedAt="2026-12-29T12:00:00Z"
      />,
    );

    expect(screen.getByText("Indexado")).toBeInTheDocument();
    expect(screen.getByText(/disponível para perguntas/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o Assistente" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/assistente`,
    );
    expect(screen.queryByRole("button", { name: /Tentar novamente|Indexar documento/ })).toBeNull();
  });

  it("exibe estado pendente com auto-refresh e ação de indexação", () => {
    render(<DocumentIndexingPanel {...baseProps} indexingStatus="pending" indexingError={null} />);

    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(screen.getAllByText(/indexação automática em andamento/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Atualizando o status automaticamente/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Indexar documento" })).toBeInTheDocument();
  });

  it("exibe não indexado para XLSX sem botão de retry", () => {
    render(
      <DocumentIndexingPanel
        {...baseProps}
        mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        indexingStatus="not_indexed"
        indexingError={null}
      />,
    );

    expect(screen.getByText("Não indexado")).toBeInTheDocument();
    expect(screen.getByText(/não é indexado pelo assistente/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tentar novamente|Indexar documento/ })).toBeNull();
  });
});

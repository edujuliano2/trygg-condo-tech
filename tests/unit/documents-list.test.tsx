import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/documentos/actions", () => ({
  requestDocumentDownloadAction: vi.fn(),
  deleteDocumentAction: vi.fn(),
  prepareDocumentUploadAction: vi.fn(),
  confirmDocumentUploadAction: vi.fn(),
  prepareDocumentReplaceAction: vi.fn(),
  confirmDocumentReplaceAction: vi.fn(),
  retryDocumentIndexingAction: vi.fn(),
}));

import { DocumentList } from "@/components/documents/document-list";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const baseDocument = {
  condominium_id: CONDO,
  description: null,
  indexing_error: null,
  indexing_started_at: null,
  indexed_at: null,
  updated_at: "2026-12-29T12:00:00Z",
  uploaded_by: null,
};

const documents = [
  {
    ...baseDocument,
    id: "11111111-1111-4111-8111-111111111111",
    title: "Convenção do condomínio",
    original_filename: "convencao.pdf",
    mime_type: "application/pdf",
    size_bytes: 1024 * 1024,
    uploaded_by_name: "Síndico Teste",
    indexing_status: "indexed" as const,
    created_at: "2026-12-29T12:00:00Z",
  },
  {
    ...baseDocument,
    id: "22222222-2222-4222-8222-222222222222",
    title: "Regimento interno",
    original_filename: "regimento.docx",
    mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    size_bytes: 2048,
    uploaded_by_name: "Maria",
    indexing_status: "failed" as const,
    created_at: "2026-12-28T12:00:00Z",
  },
];

describe("DocumentList", () => {
  it("renderiza tabela acessível e lista mobile com links de detalhe", () => {
    render(<DocumentList condominiumId={CONDO} documents={documents} />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Convenção do condomínio" }).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getByRole("link", { name: "Ver detalhes de Convenção do condomínio" }),
    ).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos/11111111-1111-4111-8111-111111111111`,
    );
    expect(screen.getAllByText("Indexado").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Falha na indexação").length).toBeGreaterThan(0);
    expect(screen.getByText("2 de 2 documento(s) nesta página")).toBeInTheDocument();
  });

  it("filtra por busca e por estado de indexação", () => {
    render(<DocumentList condominiumId={CONDO} documents={documents} />);

    fireEvent.change(screen.getByLabelText("Buscar documentos"), {
      target: { value: "regimento" },
    });
    expect(screen.getByText("1 de 2 documento(s) nesta página")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Buscar documentos"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "failed" } });
    expect(screen.getByText("1 de 2 documento(s) nesta página")).toBeInTheDocument();
    expect(screen.getAllByText("Regimento interno").length).toBeGreaterThan(0);
  });

  it("mostra estado vazio de filtro com ação para limpar", () => {
    render(<DocumentList condominiumId={CONDO} documents={documents} />);

    fireEvent.change(screen.getByLabelText("Buscar documentos"), {
      target: { value: "inexistente" },
    });
    expect(screen.getByText("0 de 2 documento(s) nesta página")).toBeInTheDocument();
    expect(screen.getByText("Nenhum documento encontrado")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Limpar filtros" })[0]!);
    expect(screen.getByText("2 de 2 documento(s) nesta página")).toBeInTheDocument();
  });
});

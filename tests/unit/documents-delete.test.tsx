import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { deleteActionMock, pushMock, refreshMock } = vi.hoisted(() => ({
  deleteActionMock: vi.fn(),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/[id]/documentos/actions", () => ({
  deleteDocumentAction: deleteActionMock,
  prepareDocumentReplaceAction: vi.fn(),
  confirmDocumentReplaceAction: vi.fn(),
  requestDocumentDownloadAction: vi.fn(),
}));

import { DocumentDeleteButton } from "@/components/documents/document-delete-button";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("DocumentDeleteButton", () => {
  beforeEach(() => {
    deleteActionMock.mockReset();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  it("exige confirmação explícita e cancelar não altera nada", async () => {
    const user = userEvent.setup();
    render(
      <DocumentDeleteButton condominiumId={CONDO} documentId={DOC} documentTitle="Contrato" />,
    );

    await user.click(screen.getByRole("button", { name: "Excluir documento" }));

    expect(screen.getByText(/Excluir definitivamente o documento/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar exclusão" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.getByRole("button", { name: "Excluir documento" })).toBeInTheDocument();
    expect(deleteActionMock).not.toHaveBeenCalled();
  });

  it("confirma exclusão, chama a ação e redireciona para a lista", async () => {
    const user = userEvent.setup();
    deleteActionMock.mockResolvedValue({ ok: true, message: "Documento excluído com sucesso." });

    render(
      <DocumentDeleteButton condominiumId={CONDO} documentId={DOC} documentTitle="Contrato" />,
    );

    await user.click(screen.getByRole("button", { name: "Excluir documento" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    await waitFor(() => expect(deleteActionMock).toHaveBeenCalledTimes(1));
    const formData = deleteActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("documentId")).toBe(DOC);
    expect(pushMock).toHaveBeenCalledWith(`/condominios/${CONDO}/documentos`);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("exibe erro genérico quando a exclusão falha", async () => {
    const user = userEvent.setup();
    deleteActionMock.mockResolvedValue({
      ok: false,
      formError: "Documento não encontrado.",
    });

    render(
      <DocumentDeleteButton condominiumId={CONDO} documentId={DOC} documentTitle="Contrato" />,
    );

    await user.click(screen.getByRole("button", { name: "Excluir documento" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    expect(await screen.findByText("Documento não encontrado.")).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prepareActionMock, confirmActionMock, pushMock, refreshMock } = vi.hoisted(() => ({
  prepareActionMock: vi.fn(),
  confirmActionMock: vi.fn(),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/[id]/documentos/actions", () => ({
  prepareDocumentUploadAction: prepareActionMock,
  confirmDocumentUploadAction: confirmActionMock,
  requestDocumentDownloadAction: vi.fn(),
}));

vi.mock("@/lib/supabase/browser", () => ({
  createSupabaseBrowserClient: vi.fn(() => ({
    storage: {
      from: () => ({ uploadToSignedUrl: vi.fn().mockResolvedValue({ error: null }) }),
    },
  })),
}));

import { DocumentUploadForm } from "@/components/documents/document-upload-form";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("DocumentUploadForm", () => {
  beforeEach(() => {
    prepareActionMock.mockReset();
    confirmActionMock.mockReset();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  it("associa labels e exige seleção de arquivo", async () => {
    const user = userEvent.setup();
    render(<DocumentUploadForm condominiumId={CONDO} condominiumName="Bloco A" />);

    expect(screen.getByLabelText("Arquivo")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toBeInTheDocument();
    expect(screen.getByLabelText("Descrição (opcional)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Enviar documento" }));

    expect(await screen.findByText("Selecione um arquivo para enviar.")).toBeInTheDocument();
    expect(prepareActionMock).not.toHaveBeenCalled();
  });

  it("rejeita formato não permitido no cliente antes de chamar o servidor", async () => {
    render(<DocumentUploadForm condominiumId={CONDO} condominiumName="Bloco A" />);

    const file = new File(["conteudo"], "malware.exe", { type: "application/octet-stream" });
    fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [file] } });

    expect(await screen.findByText(/Formato de arquivo não permitido/i)).toBeInTheDocument();
    expect(prepareActionMock).not.toHaveBeenCalled();
  });
});

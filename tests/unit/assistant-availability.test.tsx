import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

import { AssistantAvailability } from "@/components/assistant/assistant-availability";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const baseSummary = {
  indexed: 0,
  pending: 0,
  indexing: 0,
  failed: 0,
  notIndexed: 0,
  total: 0,
};

beforeEach(() => {
  refreshMock.mockReset();
});

describe("AssistantAvailability", () => {
  it("não renderiza nada quando há documentos indexados", () => {
    const { container } = render(
      <AssistantAvailability
        condominiumId={CONDO}
        summary={{ ...baseSummary, indexed: 1, total: 1 }}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("mostra estado de indexação em andamento com auto-refresh e link para documentos", () => {
    render(
      <AssistantAvailability
        condominiumId={CONDO}
        summary={{ ...baseSummary, pending: 1, indexing: 1, total: 2 }}
      />,
    );

    expect(
      screen.getByText("Documentos em indexação — você poderá perguntar em instantes"),
    ).toBeInTheDocument();
    expect(screen.getByText(/indexação é automática e está em andamento/i)).toBeInTheDocument();
    expect(screen.getByText(/2 documentos/)).toBeInTheDocument();
    expect(
      screen.getByText(/Indexação automática em andamento — a página será atualizada/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver documentos e estados" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos`,
    );
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("mostra aviso de falha na indexação com link para tentar novamente", () => {
    render(
      <AssistantAvailability
        condominiumId={CONDO}
        summary={{ ...baseSummary, failed: 2, total: 2 }}
      />,
    );

    expect(screen.getByText("Não foi possível indexar os documentos")).toBeInTheDocument();
    expect(screen.getByText(/indexação automática de 2 documentos falhou/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver documentos e tentar novamente" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos`,
    );
    expect(screen.queryByText(/será atualizada automaticamente/i)).toBeNull();
  });

  it("explica que somente PDF, DOCX e TXT são indexáveis quando há apenas formatos não indexados", () => {
    render(
      <AssistantAvailability
        condominiumId={CONDO}
        summary={{ ...baseSummary, notIndexed: 1, total: 1 }}
      />,
    );

    expect(screen.getByText("Somente PDF, DOCX e TXT podem ser consultados")).toBeInTheDocument();
    expect(screen.getByText(/não são indexados pelo assistente/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enviar documento compatível" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos/novo`,
    );
  });

  it("orienta a enviar o primeiro documento quando o condomínio não tem documentos", () => {
    render(<AssistantAvailability condominiumId={CONDO} summary={baseSummary} />);

    expect(screen.getByText("É necessário ter documentos indexados")).toBeInTheDocument();
    expect(
      screen.getByText(/A indexação é automática e leva alguns instantes/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enviar documento" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/documentos/novo`,
    );
  });
});

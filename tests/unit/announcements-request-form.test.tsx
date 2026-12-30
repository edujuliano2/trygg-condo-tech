import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateMock, pushMock, refreshMock } = vi.hoisted(() => ({
  generateMock: vi.fn(),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/[id]/comunicados/actions", () => ({
  generateAnnouncementAction: generateMock,
  saveAnnouncementDraftAction: vi.fn(),
  startAnnouncementRevisionAction: vi.fn(),
  approveAnnouncementAction: vi.fn(),
  deleteAnnouncementAction: vi.fn(),
}));

import { AnnouncementRequestForm } from "@/components/announcements/announcement-request-form";

const CONDO = "11111111-1111-4111-8111-111111111111";
const usage = { userUsedHour: 1, userLimitHour: 10, orgUsedMonth: 2, orgLimitMonth: 100 };

beforeEach(() => {
  generateMock.mockReset();
  pushMock.mockReset();
  refreshMock.mockReset();
});

describe("AnnouncementRequestForm", () => {
  it("valida solicitação vazia e não chama a action", async () => {
    const user = userEvent.setup();
    render(
      <AnnouncementRequestForm condominiumId={CONDO} hasIndexedDocuments={false} usage={usage} />,
    );

    expect(screen.getByRole("button", { name: "Gerar comunicado" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Gerar comunicado" }));
    expect(generateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Gerações: 1\/10 nesta hora · 2\/100 neste mês/)).toBeInTheDocument();
    expect(screen.getByText(/não possui documentos indexados/)).toBeInTheDocument();
  });

  it("envia a solicitação, redireciona para o rascunho e preserva o texto em erro", async () => {
    const user = userEvent.setup();
    generateMock.mockResolvedValueOnce({
      ok: true,
      announcementId: "ann-1",
      versionNumber: 1,
      lockVersion: 1,
    });

    render(<AnnouncementRequestForm condominiumId={CONDO} hasIndexedDocuments usage={usage} />);

    const textarea = screen.getByLabelText("Solicitação do comunicado");
    await user.type(textarea, "Avisar manutenção do elevador");
    await user.click(screen.getByRole("button", { name: "Gerar comunicado" }));

    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(1));
    const formData = generateMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("solicitation")).toBe("Avisar manutenção do elevador");
    expect(pushMock).toHaveBeenCalledWith(`/condominios/${CONDO}/comunicados/ann-1`);
    expect(refreshMock).toHaveBeenCalled();

    generateMock.mockResolvedValueOnce({
      ok: false,
      formError: "Não foi possível gerar o comunicado agora. Sua solicitação foi mantida.",
    });
    await user.type(screen.getByLabelText("Solicitação do comunicado"), " e pintura");
    await user.click(screen.getByRole("button", { name: "Gerar comunicado" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/indisponível|mantida/i);
    expect(screen.getByLabelText("Solicitação do comunicado")).toHaveValue(
      "Avisar manutenção do elevador e pintura",
    );
  });

  it("bloqueia geração quando o limite foi atingido", () => {
    render(
      <AnnouncementRequestForm
        condominiumId={CONDO}
        hasIndexedDocuments={false}
        usage={{ userUsedHour: 10, userLimitHour: 10, orgUsedMonth: 2, orgLimitMonth: 100 }}
      />,
    );

    expect(screen.getByText(/Limite de gerações atingido neste período/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gerar comunicado" })).toBeDisabled();
  });
});

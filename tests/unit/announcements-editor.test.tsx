import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { saveMock, refreshMock } = vi.hoisted(() => ({
  saveMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/comunicados/actions", () => ({
  generateAnnouncementAction: vi.fn(),
  saveAnnouncementDraftAction: saveMock,
  startAnnouncementRevisionAction: vi.fn(),
  approveAnnouncementAction: vi.fn(),
  deleteAnnouncementAction: vi.fn(),
}));

import { AnnouncementEditor } from "@/components/announcements/announcement-editor";

const CONDO = "11111111-1111-4111-8111-111111111111";
const ANN = "22222222-2222-4222-8222-222222222222";
const usage = { userUsedHour: 1, userLimitHour: 10, orgUsedMonth: 2, orgLimitMonth: 100 };

const baseProps = {
  condominiumId: CONDO,
  announcementId: ANN,
  initialTitle: "Aviso de manutenção",
  initialSubject: "Avisos de manutenção",
  initialBody: "Corpo inicial do comunicado.",
  initialLockVersion: 2,
  solicitation: "Avisar manutenção",
  usage,
};

beforeEach(() => {
  saveMock.mockReset();
  refreshMock.mockReset();
});

describe("AnnouncementEditor", () => {
  it("salva o rascunho com lock_version e mostra sucesso", async () => {
    const user = userEvent.setup();
    saveMock.mockResolvedValue({
      ok: true,
      message: "Rascunho salvo com sucesso.",
      lockVersion: 3,
      versionNumber: 1,
    });

    render(<AnnouncementEditor {...baseProps} />);

    await user.clear(screen.getByLabelText("Título"));
    await user.type(screen.getByLabelText("Título"), "Novo título");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const formData = saveMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("announcementId")).toBe(ANN);
    expect(formData.get("expectedLockVersion")).toBe("2");
    expect(formData.get("title")).toBe("Novo título");
    expect(formData.get("subject")).toBe("Avisos de manutenção");
    expect(formData.get("body")).toBe("Corpo inicial do comunicado.");
    expect(await screen.findByText("Rascunho salvo com sucesso.")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalled();
  });

  it("exibe conflito com ação de recarregar e não perde o texto editado", async () => {
    const user = userEvent.setup();
    saveMock.mockResolvedValue({
      ok: false,
      conflict: true,
      formError: "Este comunicado foi alterado após a sua abertura.",
    });

    render(<AnnouncementEditor {...baseProps} />);

    const body = screen.getByLabelText("Corpo do comunicado");
    await user.clear(body);
    await user.type(body, "Texto preservado");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/alterado após a sua abertura/);
    expect(screen.getByRole("button", { name: "Recarregar comunicado" })).toBeInTheDocument();
    expect(body).toHaveValue("Texto preservado");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("permite editar assunto com Outro e aplicar erros de campo do servidor", async () => {
    const user = userEvent.setup();
    saveMock.mockResolvedValue({
      ok: false,
      fieldErrors: { subject: ["Informe o assunto do comunicado."] },
    });

    render(<AnnouncementEditor {...baseProps} />);

    await user.selectOptions(screen.getByLabelText("Assunto"), "Outro");
    const other = screen.getByLabelText("Outro assunto");
    await user.type(other, "Assunto personalizado");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const formData = saveMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("subject")).toBe("Assunto personalizado");
    expect(await screen.findByText("Informe o assunto do comunicado.")).toBeInTheDocument();
  });
});

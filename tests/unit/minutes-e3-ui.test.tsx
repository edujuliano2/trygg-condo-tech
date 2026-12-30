import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { approveMock, startRevisionMock, deleteMock, refreshMock } = vi.hoisted(() => ({
  approveMock: vi.fn(),
  startRevisionMock: vi.fn(),
  deleteMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/atas/actions", () => ({
  approveMinuteAction: approveMock,
  startMinuteRevisionAction: startRevisionMock,
  deleteMinuteAction: deleteMock,
  generateMinuteAction: vi.fn(),
  saveMinuteDraftAction: vi.fn(),
}));

import { ApproveMinuteDialog } from "@/components/minutes/approve-minute-dialog";
import { CopyMinuteButton } from "@/components/minutes/copy-minute-button";
import { MinuteApprovedActions } from "@/components/minutes/minute-approved-actions";
import { PrintMinuteButton } from "@/components/minutes/print-minute-button";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  approveMock.mockReset();
  startRevisionMock.mockReset();
  deleteMock.mockReset();
  refreshMock.mockReset();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn(async () => undefined) },
    configurable: true,
  });
});

describe("componentes E3 de atas", () => {
  it("aprova ata com confirmação explícita e trata conflito", async () => {
    const user = userEvent.setup();
    approveMock.mockResolvedValueOnce({
      ok: true,
      lockVersion: 4,
      message: "Ata aprovada com sucesso.",
    });

    render(
      <ApproveMinuteDialog
        condominiumId={CONDO}
        minuteId={MINUTE}
        expectedLockVersion={3}
        minuteTitle="Ata da AGO"
      />,
    );

    await user.click(screen.getByRole("button", { name: "Aprovar ata" }));
    expect(
      screen.getByText(/A aprovação explícita registra seu nome e a data/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirmar aprovação" }));

    await waitFor(() => expect(approveMock).toHaveBeenCalledTimes(1));
    const formData = approveMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("minuteId")).toBe(MINUTE);
    expect(formData.get("expectedLockVersion")).toBe("3");
    expect(refreshMock).toHaveBeenCalled();

    approveMock.mockResolvedValueOnce({
      ok: false,
      conflict: true,
      formError: "Esta ata foi alterada após a sua abertura.",
    });
    await user.click(screen.getByRole("button", { name: "Aprovar ata" }));
    await user.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    expect(await screen.findByRole("button", { name: "Recarregar ata" })).toBeInTheDocument();
  });

  it("exibe ações da ata aprovada (copiar, imprimir, editar e excluir)", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    startRevisionMock.mockResolvedValueOnce({ ok: true, lockVersion: 4, versionNumber: 2 });

    render(
      <MinuteApprovedActions
        condominiumId={CONDO}
        minuteId={MINUTE}
        expectedLockVersion={3}
        minuteTitle="Ata da AGO"
        copyText={"Ata da AGO\n\nCorpo"}
      />,
    );

    expect(screen.getByRole("link", { name: /Imprimir \/ Salvar em PDF/ })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/atas/${MINUTE}/imprimir`,
    );
    expect(screen.getByRole("button", { name: "Editar ata" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir ata" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copiar texto" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/copiado/i);
    expect(writeText).toHaveBeenCalledWith("Ata da AGO\n\nCorpo");

    await user.click(screen.getByRole("button", { name: "Editar ata" }));
    await user.click(screen.getByRole("button", { name: "Criar nova versão em rascunho" }));
    await waitFor(() => expect(startRevisionMock).toHaveBeenCalledTimes(1));
    const formData = startRevisionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("expectedLockVersion")).toBe("3");
  });

  it("copia texto com fallback de erro e renderiza botão de impressão", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
      configurable: true,
    });

    render(
      <>
        <CopyMinuteButton text="Texto" />
        <PrintMinuteButton />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Copiar texto" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/copie manualmente/i);
    expect(screen.getByRole("button", { name: "Imprimir / Salvar em PDF" })).toBeInTheDocument();
  });
});

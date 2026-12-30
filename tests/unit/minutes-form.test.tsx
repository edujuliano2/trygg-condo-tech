import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

vi.mock("@/app/(app)/condominios/[id]/atas/actions", () => ({
  generateMinuteAction: generateMock,
  saveMinuteDraftAction: vi.fn(),
  startMinuteRevisionAction: vi.fn(),
  approveMinuteAction: vi.fn(),
  deleteMinuteAction: vi.fn(),
}));

import { MinuteForm } from "@/components/minutes/minute-form";

const CONDO = "11111111-1111-4111-8111-111111111111";
const usage = { userUsedHour: 1, userLimitHour: 5, orgUsedMonth: 2, orgLimitMonth: 50 };

beforeEach(() => {
  generateMock.mockReset();
  pushMock.mockReset();
  refreshMock.mockReset();
});

async function fillMinimalValidForm(user: ReturnType<typeof userEvent.setup>) {
  fireEvent.change(screen.getByLabelText("Data da reunião"), {
    target: { value: "2026-12-30" },
  });
  await user.type(screen.getByLabelText("Pauta 1"), "Aprovação do orçamento");
}

describe("MinuteForm", () => {
  it("valida campos obrigatórios inline e não chama a action", async () => {
    const user = userEvent.setup();
    render(<MinuteForm condominiumId={CONDO} usage={usage} />);

    await user.click(screen.getByRole("button", { name: "Gerar ata" }));

    expect(await screen.findByText("Informe a data da reunião.")).toBeInTheDocument();
    expect(screen.getByText("Informe ao menos uma pauta da reunião.")).toBeInTheDocument();
    expect(generateMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Gerações: 1\/5 nesta hora · 2\/50 neste mês/)).toBeInTheDocument();
  });

  it("gera ata com listas dinâmicas, envia JSON e redireciona para o rascunho", async () => {
    const user = userEvent.setup();
    generateMock.mockResolvedValueOnce({
      ok: true,
      minuteId: "minute-1",
      versionNumber: 1,
      lockVersion: 1,
    });

    render(<MinuteForm condominiumId={CONDO} usage={usage} />);

    await fillMinimalValidForm(user);
    await user.click(screen.getByRole("button", { name: "Adicionar participante" }));
    await user.type(screen.getByLabelText("Nome do participante 1"), "Ana Silva");
    await user.type(
      screen.getByLabelText("Papel ou unidade do participante 1 (opcional)"),
      "Síndica",
    );
    await user.click(screen.getByRole("button", { name: "Adicionar pauta" }));
    await user.type(screen.getByLabelText("Pauta 2"), "Manutenção do elevador");
    await user.click(screen.getByRole("button", { name: "Mover pauta 2 para cima" }));
    await user.type(
      screen.getByLabelText("Deliberações / decisões (opcional)"),
      "Orçamento aprovado.",
    );
    await user.type(
      screen.getByLabelText("Notas / informações da reunião (opcional)"),
      "Reunião no salão.",
    );
    await user.click(screen.getByRole("button", { name: "Gerar ata" }));

    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(1));
    const formData = generateMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("meetingType")).toBe("ago");
    expect(formData.get("meetingDate")).toBe("2026-12-30");
    expect(JSON.parse(String(formData.get("participants")))).toEqual([
      { name: "Ana Silva", role: "Síndica" },
    ]);
    expect(JSON.parse(String(formData.get("agendaItems")))).toEqual([
      "Manutenção do elevador",
      "Aprovação do orçamento",
    ]);
    expect(formData.get("deliberations")).toBe("Orçamento aprovado.");
    expect(pushMock).toHaveBeenCalledWith(`/condominios/${CONDO}/atas/minute-1`);
    expect(refreshMock).toHaveBeenCalled();
  });

  it("exige texto quando o tipo é Outro e permite remover participante/pauta", async () => {
    const user = userEvent.setup();
    render(<MinuteForm condominiumId={CONDO} usage={usage} />);

    await user.selectOptions(screen.getByLabelText("Tipo de reunião"), "outro");
    expect(screen.getByLabelText("Descreva o tipo de reunião")).toBeInTheDocument();
    await fillMinimalValidForm(user);
    await user.click(screen.getByRole("button", { name: "Gerar ata" }));
    expect(
      await screen.findByText(/Descreva o tipo de reunião quando selecionar/),
    ).toBeInTheDocument();
    expect(generateMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Adicionar participante" }));
    await user.click(screen.getByRole("button", { name: "Remover participante 1" }));
    expect(screen.queryByLabelText("Nome do participante 1")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Adicionar pauta" }));
    expect(screen.getByLabelText("Pauta 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remover pauta 2" }));
    expect(screen.queryByLabelText("Pauta 2")).not.toBeInTheDocument();
  });

  it("preserva os campos preenchidos em erro do provedor", async () => {
    const user = userEvent.setup();
    generateMock.mockResolvedValueOnce({
      ok: false,
      formError: "Não foi possível gerar a ata agora. Suas informações foram mantidas.",
    });

    render(<MinuteForm condominiumId={CONDO} usage={usage} />);
    await fillMinimalValidForm(user);
    await user.type(
      screen.getByLabelText("Notas / informações da reunião (opcional)"),
      "Nota preservada",
    );
    await user.click(screen.getByRole("button", { name: "Gerar ata" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/mantidas/i);
    expect(screen.getByLabelText("Pauta 1")).toHaveValue("Aprovação do orçamento");
    expect(screen.getByLabelText("Notas / informações da reunião (opcional)")).toHaveValue(
      "Nota preservada",
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("bloqueia geração quando o limite foi atingido", () => {
    render(
      <MinuteForm
        condominiumId={CONDO}
        usage={{ userUsedHour: 5, userLimitHour: 5, orgUsedMonth: 2, orgLimitMonth: 50 }}
      />,
    );

    expect(
      screen.getByText(/Limite de gerações de atas atingido neste período/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gerar ata" })).toBeDisabled();
  });
});

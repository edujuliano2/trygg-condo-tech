import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { saveMock, generateMock, deleteMock, pushMock, refreshMock } = vi.hoisted(() => ({
  saveMock: vi.fn(),
  generateMock: vi.fn(),
  deleteMock: vi.fn(),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("@/app/(app)/condominios/[id]/atas/actions", () => ({
  saveMinuteDraftAction: saveMock,
  generateMinuteAction: generateMock,
  deleteMinuteAction: deleteMock,
  startMinuteRevisionAction: vi.fn(),
  approveMinuteAction: vi.fn(),
}));

import { DeleteMinuteDialog } from "@/components/minutes/delete-minute-dialog";
import { MinuteEditor } from "@/components/minutes/minute-editor";
import { MinuteGaps } from "@/components/minutes/minute-gaps";
import { MinuteSectionsView } from "@/components/minutes/minute-sections-view";
import { MinuteSensitiveThemeAlert } from "@/components/minutes/minute-sensitive-theme-alert";
import { MinuteVersionHistory } from "@/components/minutes/minute-version-history";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

const meeting = {
  meetingType: "ago" as const,
  meetingTypeOther: null,
  meetingDate: "2026-12-30",
  meetingTime: "19:00",
  location: "Salão",
  participants: [{ name: "Ana Silva", role: "Síndica" }],
  agendaItems: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado.",
  notes: null,
};

const sections = {
  header: "Ata da AGO de 30/12/2026.",
  participants: ["Ana Silva — Síndica"],
  agenda: ["Aprovação do orçamento"],
  deliberations: "Orçamento aprovado.",
  decisions: ["Aprovar o orçamento."],
  closing: "Reunião encerrada.",
};

const versions = [
  {
    id: "v2",
    minute_id: MINUTE,
    condominium_id: CONDO,
    organization_id: "org-1",
    version_number: 2,
    title: "Ata v2",
    body: "Corpo 2",
    status: "draft" as const,
    origin: "ai_generation" as const,
    sections,
    input_snapshot: {
      meeting_type: "ago" as const,
      meeting_type_other: null,
      meeting_date: "2026-12-30",
      meeting_time: "19:00",
      location: "Salão",
      participants: [],
      agenda_items: ["Pauta"],
      deliberations: null,
      notes: null,
    },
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
    minute_id: MINUTE,
    condominium_id: CONDO,
    organization_id: "org-1",
    version_number: 1,
    title: "Ata v1",
    body: "Corpo 1",
    status: "approved" as const,
    origin: "manual_edit" as const,
    sections,
    input_snapshot: null,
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
  saveMock.mockReset();
  generateMock.mockReset();
  deleteMock.mockReset();
  pushMock.mockReset();
  refreshMock.mockReset();
});

describe("componentes de ata (detalhe/editor)", () => {
  it("salva rascunho e exibe conflito com recarga", async () => {
    const user = userEvent.setup();
    saveMock.mockResolvedValueOnce({
      ok: true,
      message: "Rascunho salvo com sucesso.",
      lockVersion: 2,
    });

    render(
      <MinuteEditor
        condominiumId={CONDO}
        minuteId={MINUTE}
        initialTitle="Ata"
        initialBody="Corpo"
        initialLockVersion={1}
        initialMeeting={meeting}
        usage={null}
      />,
    );

    await user.clear(screen.getByLabelText("Título da ata"));
    await user.type(screen.getByLabelText("Título da ata"), "Ata revisada");
    await user.clear(screen.getByLabelText("Corpo da ata"));
    await user.type(screen.getByLabelText("Corpo da ata"), "Corpo revisado");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const formData = saveMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("minuteId")).toBe(MINUTE);
    expect(formData.get("expectedLockVersion")).toBe("1");
    expect(formData.get("title")).toBe("Ata revisada");
    expect(await screen.findByText("Rascunho salvo com sucesso.")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalled();

    saveMock.mockResolvedValueOnce({
      ok: false,
      conflict: true,
      formError: "Esta ata foi alterada após a sua abertura.",
      currentLockVersion: 5,
    });
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByRole("button", { name: "Recarregar ata" })).toBeInTheDocument();
    expect(screen.getByText(/alterada após a sua abertura/)).toBeInTheDocument();
  });

  it("exibe seções estruturadas, lacunas e alerta de tema sensível", () => {
    render(
      <>
        <MinuteSectionsView sections={sections} />
        <MinuteGaps gaps={["Data da próxima reunião"]} />
        <MinuteSensitiveThemeAlert flags={{ sensitive_topics: ["financeiro"] }} />
      </>,
    );

    expect(screen.getByRole("heading", { name: "Cabeçalho" })).toBeInTheDocument();
    expect(screen.getByText("Ana Silva — Síndica")).toBeInTheDocument();
    expect(screen.getByText("Aprovar o orçamento.")).toBeInTheDocument();
    expect(screen.getByText(/Pontos para confirmar antes de aprovar/)).toBeInTheDocument();
    expect(screen.getByText("Data da próxima reunião")).toBeInTheDocument();
    expect(screen.getByText(/Tema sensível identificado/)).toBeInTheDocument();
    expect(screen.getByText(/financeiro/)).toBeInTheDocument();
  });

  it("lista versões com status, origem, autoria e links", () => {
    render(
      <MinuteVersionHistory
        condominiumId={CONDO}
        minuteId={MINUTE}
        versions={versions}
        currentVersionNumber={2}
        selectedVersionNumber={2}
      />,
    );

    const current = screen.getByRole("link", { name: "Versão 2 (atual)" });
    expect(current).toHaveAttribute("href", `/condominios/${CONDO}/atas/${MINUTE}`);
    expect(current).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Versão 1" })).toHaveAttribute(
      "href",
      `/condominios/${CONDO}/atas/${MINUTE}?versao=1`,
    );
    expect(screen.getAllByText(/Síndico Teste/).length).toBe(2);
    expect(screen.getAllByText(/Gerada por IA|Edição manual/).length).toBeGreaterThanOrEqual(2);
  });

  it("confirma exclusão da ata e redireciona para a lista", async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValueOnce({ ok: true, message: "Ata excluída com sucesso." });

    render(<DeleteMinuteDialog condominiumId={CONDO} minuteId={MINUTE} minuteTitle="Ata" />);

    await user.click(screen.getByRole("button", { name: "Excluir ata" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith(`/condominios/${CONDO}/atas`);
    expect(refreshMock).toHaveBeenCalled();
  });

  it("abre o Sheet de nova versão com dados pré-preenchidos", async () => {
    const user = userEvent.setup();
    render(
      <MinuteEditor
        condominiumId={CONDO}
        minuteId={MINUTE}
        initialTitle="Ata"
        initialBody="Corpo"
        initialLockVersion={2}
        initialMeeting={meeting}
        usage={{ userUsedHour: 1, userLimitHour: 5, orgUsedMonth: 2, orgLimitMonth: 50 }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Gerar nova versão por IA" }));

    expect(
      await screen.findByRole("heading", { name: "Gerar nova versão por IA" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Pauta 1")).toHaveValue("Aprovação do orçamento");
    expect(screen.getByLabelText("Nome do participante 1")).toHaveValue("Ana Silva");
    expect(screen.getByRole("button", { name: "Gerar nova versão" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Notas / informações da reunião (opcional)"), {
      target: { value: "Nota" },
    });
  });
});

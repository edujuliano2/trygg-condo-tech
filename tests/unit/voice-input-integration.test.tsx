import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/assistente/actions", () => ({
  askAssistantQuestionAction: vi.fn(),
}));
vi.mock("@/app/(app)/condominios/[id]/comunicados/actions", () => ({
  generateAnnouncementAction: vi.fn(),
  saveAnnouncementDraftAction: vi.fn(),
  startAnnouncementRevisionAction: vi.fn(),
  approveAnnouncementAction: vi.fn(),
  deleteAnnouncementAction: vi.fn(),
}));
vi.mock("@/app/(app)/condominios/[id]/atas/actions", () => ({
  generateMinuteAction: vi.fn(),
  saveMinuteDraftAction: vi.fn(),
  startMinuteRevisionAction: vi.fn(),
  approveMinuteAction: vi.fn(),
  deleteMinuteAction: vi.fn(),
}));
vi.mock("@/app/(app)/condominios/[id]/tarefas/actions", () => ({
  createTaskAction: vi.fn(),
  updateTaskAction: vi.fn(),
  updateTaskStatusAction: vi.fn(),
  deleteTaskAction: vi.fn(),
}));
vi.mock("@/app/(app)/condominios/[id]/documentos/actions", () => ({
  prepareDocumentUploadAction: vi.fn(),
  confirmDocumentUploadAction: vi.fn(),
  requestDocumentDownloadAction: vi.fn(),
}));
vi.mock("@/lib/supabase/browser", () => ({
  createSupabaseBrowserClient: vi.fn(() => ({
    storage: { from: () => ({ uploadToSignedUrl: vi.fn() }) },
  })),
}));

import { AnnouncementEditor } from "@/components/announcements/announcement-editor";
import { AnnouncementRequestForm } from "@/components/announcements/announcement-request-form";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { DocumentUploadForm } from "@/components/documents/document-upload-form";
import { MinuteEditor } from "@/components/minutes/minute-editor";
import { MinuteForm } from "@/components/minutes/minute-form";
import { TaskForm } from "@/components/tasks/task-form";

const CONDO = "11111111-1111-4111-8111-111111111111";
const MINUTE = "22222222-2222-4222-8222-222222222222";

const meeting = {
  meetingType: "ago" as const,
  meetingTypeOther: null,
  meetingDate: "2026-12-30",
  meetingTime: "19:00",
  location: "Salão",
  participants: [],
  agendaItems: ["Pauta"],
  deliberations: null,
  notes: null,
};

function voiceButtons() {
  return screen.queryAllByRole("button", { name: /^(Ditar por voz em|Tentar ditar novamente em)/ });
}

describe("integração do VoiceInput nos campos elegíveis", () => {
  it("aplica no Assistente, Comunicado (novo/editor/nova versão), Ata (form/editor), Tarefa e Documento — e apenas nesses campos", async () => {
    const assistant = render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={null}
        initialMessages={[]}
        usage={null}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Ditar por voz em pergunta do assistente" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
    assistant.unmount();

    render(
      <AnnouncementRequestForm condominiumId={CONDO} hasIndexedDocuments={false} usage={null} />,
    );
    expect(
      screen.getByRole("button", { name: "Ditar por voz em solicitação do comunicado" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
  });

  it("integra editor, nova versão, atas, tarefa e documento sem botão em campos não elegíveis", async () => {
    const user = userEvent.setup();

    const editor = render(
      <AnnouncementEditor
        condominiumId={CONDO}
        announcementId="ann-1"
        initialTitle="Título"
        initialSubject="Avisos de manutenção"
        initialBody="Corpo"
        initialLockVersion={1}
        solicitation="Solicitação"
        usage={null}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Ditar por voz em corpo do comunicado" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
    expect(screen.getByLabelText("Título").closest('[data-slot="voice-input"]')).toBeNull();
    await user.click(screen.getByRole("button", { name: "Gerar nova versão por IA" }));
    expect(
      await screen.findByRole("button", { name: "Ditar por voz em solicitação de nova versão" }),
    ).toBeInTheDocument();
    editor.unmount();

    render(<MinuteForm condominiumId={CONDO} usage={null} />);
    expect(
      screen.getByRole("button", { name: "Ditar por voz em deliberações da ata" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ditar por voz em notas da reunião" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(2);
    expect(
      screen.getByLabelText("Tipo de reunião").closest('[data-slot="voice-input"]'),
    ).toBeNull();
    expect(
      screen.getByLabelText("Data da reunião").closest('[data-slot="voice-input"]'),
    ).toBeNull();
    expect(screen.getByLabelText("Pauta 1").closest('[data-slot="voice-input"]')).toBeNull();
  });

  it("integra editor de ata, tarefa e documento", () => {
    const minuteEditor = render(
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
    expect(
      screen.getByRole("button", { name: "Ditar por voz em corpo da ata" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
    expect(screen.getByLabelText("Título da ata").closest('[data-slot="voice-input"]')).toBeNull();
    minuteEditor.unmount();

    const taskForm = render(<TaskForm condominiumId={CONDO} onSuccess={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Ditar por voz em descrição da tarefa" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
    expect(screen.getByLabelText("Título").closest('[data-slot="voice-input"]')).toBeNull();
    expect(
      screen.getByLabelText("Prazo (opcional)").closest('[data-slot="voice-input"]'),
    ).toBeNull();
    taskForm.unmount();

    render(<DocumentUploadForm condominiumId={CONDO} condominiumName="Condomínio Alfa" />);
    expect(
      screen.getByRole("button", { name: "Ditar por voz em descrição do documento" }),
    ).toBeInTheDocument();
    expect(voiceButtons()).toHaveLength(1);
    expect(screen.getByLabelText("Título").closest('[data-slot="voice-input"]')).toBeNull();
  });
});

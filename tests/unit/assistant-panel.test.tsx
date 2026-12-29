import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { askActionMock, refreshMock } = vi.hoisted(() => ({
  askActionMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/app/(app)/condominios/[id]/assistente/actions", () => ({
  askAssistantQuestionAction: askActionMock,
  deleteConversationAction: vi.fn(),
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

import { AssistantPanel } from "@/components/assistant/assistant-panel";

const CONDO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CONV = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const usage = {
  userUsedHour: 1,
  userLimitHour: 20,
  orgUsedMonth: 5,
  orgLimitMonth: 300,
};

const initialMessages = [
  {
    id: "m1",
    role: "user" as const,
    content: "Qual o horário da portaria?",
    citations: [],
    model: null,
    createdAt: "2026-12-29T12:00:00Z",
  },
  {
    id: "m2",
    role: "assistant" as const,
    content: "A portaria funciona 24 horas [1].",
    citations: [
      {
        index: 1,
        document_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        document_title: "Contrato",
        page_number: 2,
        chunk_index: 0,
        excerpt: "A portaria funciona 24 horas por dia.",
      },
    ],
    model: "gpt-4o-mini",
    createdAt: "2026-12-29T12:00:01Z",
  },
];

beforeEach(() => {
  askActionMock.mockReset();
  refreshMock.mockReset();
});

describe("AssistantPanel", () => {
  it("renderiza mensagens, citação expansível com fonte segura e indicador de consumo", () => {
    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={CONV}
        initialMessages={initialMessages}
        usage={usage}
      />,
    );

    expect(screen.getByText("Qual o horário da portaria?")).toBeInTheDocument();
    expect(screen.getByText("A portaria funciona 24 horas [1].")).toBeInTheDocument();
    expect(screen.getByText("[1] Contrato")).toBeInTheDocument();
    expect(screen.getByText("Página 2")).toBeInTheDocument();
    expect(screen.getByText("Ver trecho")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir documento" })).toBeInTheDocument();
    expect(screen.getByText(/1\/20 nesta hora/)).toBeInTheDocument();
    expect(screen.getByText(/5\/300 neste mês/)).toBeInTheDocument();
  });

  it("envia pergunta, exibe resposta e citações, limpa o campo e atualiza a página", async () => {
    const user = userEvent.setup();
    askActionMock.mockResolvedValue({
      ok: true,
      conversationId: CONV,
      questionMessage: {
        id: "m3",
        role: "user",
        content: "Quais as regras de mudança?",
        citations: [],
        model: null,
        createdAt: "2026-12-29T12:01:00Z",
      },
      answerMessage: {
        id: "m4",
        role: "assistant",
        content: "Mudanças permitidas das 9h às 18h [1].",
        citations: [
          {
            index: 1,
            document_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            document_title: "Regimento",
            page_number: null,
            chunk_index: 1,
            excerpt: "Mudanças permitidas das 9h às 18h.",
          },
        ],
        model: "gpt-4o-mini",
        createdAt: "2026-12-29T12:01:02Z",
      },
    });

    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={null}
        initialMessages={[]}
        usage={usage}
      />,
    );

    const textarea = screen.getByLabelText("Pergunta");
    expect(screen.getByRole("button", { name: "Enviar pergunta" })).toBeDisabled();

    await user.type(textarea, "Quais as regras de mudança?");
    await user.click(screen.getByRole("button", { name: "Enviar pergunta" }));

    await waitFor(() => expect(askActionMock).toHaveBeenCalledTimes(1));
    const formData = askActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("condominiumId")).toBe(CONDO);
    expect(formData.get("conversationId")).toBeNull();
    expect(formData.get("question")).toBe("Quais as regras de mudança?");

    expect(await screen.findByText("Mudanças permitidas das 9h às 18h [1].")).toBeInTheDocument();
    expect(screen.getByText("[1] Regimento")).toBeInTheDocument();
    expect(textarea).toHaveValue("");
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("preserva a pergunta e oferece nova tentativa quando o provedor está indisponível (D-23)", async () => {
    const user = userEvent.setup();
    askActionMock.mockResolvedValue({
      ok: false,
      formError:
        "O assistente de IA está temporariamente indisponível. Sua pergunta foi mantida; tente novamente em instantes.",
    });

    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={null}
        initialMessages={[]}
        usage={null}
      />,
    );

    const textarea = screen.getByLabelText("Pergunta");
    await user.type(textarea, "Pergunta importante");
    await user.click(screen.getByRole("button", { name: "Enviar pergunta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/temporariamente indisponível/i);
    expect(textarea).toHaveValue("Pergunta importante");
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeEnabled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("envia conversationId quando continua uma conversa existente", async () => {
    const user = userEvent.setup();
    askActionMock.mockResolvedValue({
      ok: true,
      conversationId: CONV,
      questionMessage: {
        id: "m5",
        role: "user",
        content: "E aos domingos?",
        citations: [],
        model: null,
        createdAt: "2026-12-29T12:02:00Z",
      },
      answerMessage: {
        id: "m6",
        role: "assistant",
        content: "Aos domingos funciona normalmente [1].",
        citations: [],
        model: "gpt-4o-mini",
        createdAt: "2026-12-29T12:02:01Z",
      },
    });

    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={CONV}
        initialMessages={initialMessages}
        usage={usage}
      />,
    );

    await user.type(screen.getByLabelText("Pergunta"), "E aos domingos?");
    await user.click(screen.getByRole("button", { name: "Enviar pergunta" }));

    await waitFor(() => expect(askActionMock).toHaveBeenCalledTimes(1));
    const formData = askActionMock.mock.calls[0]?.[0] as FormData;
    expect(formData.get("conversationId")).toBe(CONV);
    expect(await screen.findByText("Aos domingos funciona normalmente [1].")).toBeInTheDocument();
  });

  it("exibe sugestões de pergunta no estado inicial e preenche o campo ao selecionar", async () => {
    const user = userEvent.setup();

    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={null}
        initialMessages={[]}
        usage={usage}
      />,
    );

    expect(screen.getByText("Pergunte sobre os documentos deste condomínio")).toBeInTheDocument();
    const suggestion = screen.getByRole("button", {
      name: "Qual o horário de funcionamento da portaria?",
    });

    await user.click(suggestion);

    expect(screen.getByLabelText("Pergunta")).toHaveValue(
      "Qual o horário de funcionamento da portaria?",
    );
    expect(screen.getByRole("button", { name: "Enviar pergunta" })).toBeEnabled();
  });

  it("informa o limite atingido e desabilita o envio de novas perguntas", async () => {
    const user = userEvent.setup();

    render(
      <AssistantPanel
        condominiumId={CONDO}
        conversationId={null}
        initialMessages={[]}
        usage={{
          userUsedHour: 20,
          userLimitHour: 20,
          orgUsedMonth: 5,
          orgLimitMonth: 300,
        }}
      />,
    );

    expect(screen.getByText(/Limite de perguntas atingido neste período/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Pergunta"), "Pergunta bloqueada");
    expect(screen.getByRole("button", { name: "Enviar pergunta" })).toBeDisabled();
    expect(askActionMock).not.toHaveBeenCalled();
  });
});

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));

import { VoiceInput } from "@/components/shared/voice-input";

const CONDO = "11111111-1111-4111-8111-111111111111";

let mediaRecorderOptions: MediaRecorderOptions | undefined;
let currentNow = 1_700_000_000_000;
let dateNowSpy: ReturnType<typeof vi.spyOn> | null = null;
const getUserMediaMock = vi.fn();
const trackStopMock = vi.fn();
const fetchMock = vi.fn();

class MockMediaRecorder {
  static isTypeSupported = vi.fn((type: string) => type.startsWith("audio/webm"));
  static stopCallCount = 0;

  state = "inactive";
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start = vi.fn(() => {
    this.state = "recording";
  });
  stop = vi.fn(() => {
    if (this.state === "inactive") {
      return;
    }
    this.state = "inactive";
    MockMediaRecorder.stopCallCount += 1;
    const data = new Blob([new Uint8Array(2048)], { type: this.mimeType });
    this.ondataavailable?.({ data });
    this.onstop?.();
  });

  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? "audio/webm";
    mediaRecorderOptions = options;
  }
}

function setupBrowserSupport() {
  vi.stubGlobal("MediaRecorder", MockMediaRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: getUserMediaMock },
    configurable: true,
  });
}

function TestHarness({
  initialValue = "",
  maxLength = 1000,
  demoMode = false,
  onSubmit = vi.fn(),
}: {
  initialValue?: string;
  maxLength?: number;
  demoMode?: boolean;
  onSubmit?: () => void;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor="voice-field">Campo de teste</label>
      <VoiceInput
        id="voice-field"
        value={value}
        onChange={setValue}
        maxLength={maxLength}
        condominiumId={CONDO}
        label="campo de teste"
        rows={3}
        demoMode={demoMode}
      />
      <p data-testid="field-value">{value}</p>
      <button type="submit">Enviar formulário</button>
    </form>
  );
}

function mockJsonResponse(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

beforeEach(() => {
  pushMock.mockReset();
  getUserMediaMock.mockReset();
  trackStopMock.mockReset();
  fetchMock.mockReset();
  mediaRecorderOptions = undefined;
  MockMediaRecorder.stopCallCount = 0;
  window.localStorage.clear();
  currentNow = 1_700_000_000_000;
  dateNowSpy = vi.spyOn(Date, "now").mockImplementation(() => currentNow);
  getUserMediaMock.mockResolvedValue({
    getTracks: () => [{ stop: trackStopMock }],
  });
  setupBrowserSupport();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  dateNowSpy?.mockRestore();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("VoiceInput", () => {
  it("exige consentimento no primeiro uso, salva em localStorage e inicia gravação após aceite", async () => {
    const user = userEvent.setup();
    render(<TestHarness />);

    expect(
      screen.getByText("O áudio é enviado para transcrição e não é armazenado."),
    ).toBeInTheDocument();

    const micButton = screen.getByRole("button", { name: "Ditar por voz em campo de teste" });
    expect(micButton).toHaveAttribute("title", "Ditar por voz em campo de teste");

    await user.click(micButton);
    const dialog = screen.getByRole("dialog", { name: "Usar microfone para ditado?" });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/não é armazenado/);
    expect(getUserMediaMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(
      screen.queryByRole("dialog", { name: "Usar microfone para ditado?" }),
    ).not.toBeInTheDocument();
    expect(getUserMediaMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await user.click(screen.getByRole("button", { name: "Aceitar e gravar" }));

    await waitFor(() => expect(getUserMediaMock).toHaveBeenCalledTimes(1));
    expect(window.localStorage.getItem("trygg:voice-consent:v1")).toBe("accepted");
    expect(await screen.findByRole("button", { name: "Parar gravação" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar gravação" })).toBeInTheDocument();
    expect(screen.getByText("Gravando áudio...")).toBeInTheDocument();
    expect(mediaRecorderOptions).toMatchObject({
      mimeType: "audio/webm;codecs=opus",
      audioBitsPerSecond: 64000,
    });
  });

  it("transcreve, insere texto editável sem auto-submit e permite múltiplas gravações", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    const onSubmit = vi.fn();
    fetchMock
      .mockImplementationOnce(() => mockJsonResponse(200, { text: "Olá mundo" }))
      .mockImplementationOnce(() => mockJsonResponse(200, { text: "Segunda frase" }));
    const user = userEvent.setup();
    render(<TestHarness initialValue="Texto existente" onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await screen.findByRole("button", { name: "Parar gravação" });
    currentNow += 1500;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/transcriptions");
    expect(init.method).toBe("POST");
    const body = init.body as FormData;
    expect(body.get("condominiumId")).toBe(CONDO);
    expect(body.get("durationMs")).toBe("1500");
    expect(screen.getByTestId("field-value")).toHaveTextContent("Texto existente Olá mundo");
    expect(
      await screen.findByText(/Texto transcrito inserido no campo\. Revise antes de enviar\./),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(trackStopMock).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await screen.findByRole("button", { name: "Parar gravação" });
    currentNow += 2000;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("field-value")).toHaveTextContent(
      "Texto existente Olá mundo Segunda frase",
    );
  });

  it("insere no cursor, respeita maxLength e avisa quando trunca", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    fetchMock.mockImplementation(() => mockJsonResponse(200, { text: "Olá mundo" }));
    const user = userEvent.setup();
    render(<TestHarness initialValue="Texto base" maxLength={14} />);
    const textarea = screen.getByLabelText("Campo de teste") as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(10, 10);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await screen.findByRole("button", { name: "Parar gravação" });
    currentNow += 1000;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("field-value")).toHaveTextContent("Texto base Olá");
    expect((screen.getByTestId("field-value").textContent ?? "").length).toBe(14);
    expect(
      await screen.findByText(/Parte da transcrição foi inserida; revise o texto\./),
    ).toBeInTheDocument();
  });

  it("cancela a gravação, descarta o áudio e não chama o endpoint", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    const user = userEvent.setup();
    render(<TestHarness initialValue="Texto" />);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await screen.findByRole("button", { name: "Cancelar gravação" });
    await user.click(screen.getByRole("button", { name: "Cancelar gravação" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("field-value")).toHaveTextContent("Texto");
    expect(
      await screen.findByRole("button", { name: "Ditar por voz em campo de teste" }),
    ).toBeInTheDocument();
    expect(trackStopMock).toHaveBeenCalled();
  });

  it("trata permissão negada mantendo o campo digitável", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    getUserMediaMock.mockRejectedValueOnce(
      Object.assign(new Error("denied"), { name: "NotAllowedError" }),
    );
    const user = userEvent.setup();
    render(<TestHarness />);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Permissão de microfone negada/);
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Campo de teste"), "Digitando normalmente");
    expect(screen.getByTestId("field-value")).toHaveTextContent("Digitando normalmente");
  });

  it("desabilita o ditado com explicação quando o navegador não suporta MediaRecorder", async () => {
    vi.stubGlobal("MediaRecorder", undefined);
    render(<TestHarness />);

    const micButton = screen.getByRole("button", { name: "Ditar por voz em campo de teste" });
    expect(micButton).toBeDisabled();
    expect(micButton).toHaveAttribute("title", "Ditado por voz indisponível neste navegador");
    expect(
      screen.getByText(
        "Ditado por voz indisponível neste navegador. Continue digitando normalmente.",
      ),
    ).toBeInTheDocument();
  });

  it("exibe erro do servidor, preserva o campo e permite nova tentativa", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    fetchMock
      .mockImplementationOnce(() =>
        mockJsonResponse(429, {
          ok: false,
          code: "AI_USAGE_LIMIT_EXCEEDED",
          message: "Limite de transcrições atingido nesta hora (20/20).",
        }),
      )
      .mockImplementationOnce(() => mockJsonResponse(200, { text: "Recuperado" }));
    const user = userEvent.setup();
    render(<TestHarness initialValue="Preservado" />);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await screen.findByRole("button", { name: "Parar gravação" });
    currentNow += 1000;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Limite de transcrições atingido nesta hora (20/20).",
    );
    expect(screen.getByTestId("field-value")).toHaveTextContent("Preservado");

    await user.click(
      screen.getByRole("button", { name: "Tentar ditar novamente em campo de teste" }),
    );
    await screen.findByRole("button", { name: "Parar gravação" });
    currentNow += 1000;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("field-value")).toHaveTextContent("Preservado Recuperado");
  });

  it("faz auto-stop aos 2 minutos e avisa no sucesso", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    fetchMock.mockImplementation(() => mockJsonResponse(200, { text: "Ata longa" }));
    dateNowSpy?.mockRestore();
    dateNowSpy = null;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-30T12:00:00Z"));
    render(<TestHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole("button", { name: "Parar gravação" })).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(120_250);
      await Promise.resolve();
    });

    expect(MockMediaRecorder.stopCallCount).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalled();
    expect(
      screen.getByText(/Limite de 2 minutos atingido\. Texto transcrito inserido no campo\./),
    ).toBeInTheDocument();
    expect(screen.getByTestId("field-value")).toHaveTextContent("Ata longa");
  });

  it("no demoMode simula gravação/transcrição sem microfone, rede ou consumo", async () => {
    window.localStorage.setItem("trygg:voice-consent:v1", "accepted");
    const user = userEvent.setup();
    render(<TestHarness demoMode />);

    await user.click(screen.getByRole("button", { name: "Ditar por voz em campo de teste" }));
    expect(getUserMediaMock).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Parar gravação" })).toBeInTheDocument();
    currentNow += 1000;
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));

    await waitFor(() =>
      expect(screen.getByTestId("field-value")).toHaveTextContent(
        "Exemplo de texto transcrito por voz.",
      ),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

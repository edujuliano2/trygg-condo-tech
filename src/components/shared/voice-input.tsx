"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertCircle, Loader2, Mic, Square, X } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  getTranscriptionExtension,
  TRANSCRIPTION_AUDIO_BITS_PER_SECOND,
  TRANSCRIPTION_CONSENT_STORAGE_KEY,
  TRANSCRIPTION_CONSENT_VALUE,
  TRANSCRIPTION_MAX_AUDIO_BYTES,
  TRANSCRIPTION_MAX_DURATION_MS,
  TRANSCRIPTION_MIN_AUDIO_BYTES,
  TRANSCRIPTION_MIN_DURATION_MS,
  TRANSCRIPTION_PREFERRED_MIME_TYPES,
} from "@/lib/transcription/constants";

interface VoiceInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  condominiumId: string;
  label?: string;
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  onBlur?: () => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean;
  demoMode?: boolean;
}

type VoicePhase = "idle" | "recording" | "processing" | "success" | "error";
type SupportStatus = "unknown" | "supported" | "unsupported";

const CONSENT_TITLE = "Usar microfone para ditado?";
const PRIVACY_NOTICE = "O áudio é enviado para transcrição e não é armazenado.";
const DEMO_TRANSCRIPTION = "Exemplo de texto transcrito por voz.";
const MAX_AUDIO_DURATION_MESSAGE =
  "Limite de 2 minutos atingido. A gravação foi interrompida e será transcrita.";

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function detectSupport(): { supported: boolean; mimeType: string | null } {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { supported: false, mimeType: null };
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return { supported: false, mimeType: null };
  }

  const supportsType = (type: string) => {
    try {
      return typeof MediaRecorder.isTypeSupported === "function"
        ? MediaRecorder.isTypeSupported(type)
        : true;
    } catch {
      return false;
    }
  };

  const mimeType = TRANSCRIPTION_PREFERRED_MIME_TYPES.find((type) => supportsType(type)) ?? null;

  return { supported: mimeType !== null, mimeType };
}

function microphoneErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";

  if (["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(name)) {
    return "Permissão de microfone negada. Permita o microfone no navegador ou continue digitando.";
  }

  if (["NotFoundError", "DevicesNotFoundError"].includes(name)) {
    return "Microfone não encontrado. Conecte um microfone ou continue digitando.";
  }

  if (["NotReadableError", "TrackStartError"].includes(name)) {
    return "Não foi possível acessar o microfone (ele pode estar em uso). Tente novamente ou continue digitando.";
  }

  return "Não foi possível acessar o microfone. Tente novamente ou continue digitando.";
}

function fallbackResponseMessage(status: number): string {
  if (status === 413) {
    return "O áudio excede o tamanho máximo permitido. Grave um trecho mais curto.";
  }
  if (status === 415) {
    return "Formato de áudio não suportado. Tente novamente.";
  }
  if (status === 422) {
    return "Não foi possível entender o áudio. Grave novamente e tente outra vez.";
  }
  if (status === 429) {
    return "Limite de transcrições atingido neste período. Tente novamente mais tarde.";
  }
  return "Não foi possível transcrever o áudio agora. Tente novamente em instantes.";
}

export function VoiceInput({
  id,
  name,
  value,
  onChange,
  maxLength,
  condominiumId,
  label = "campo",
  rows,
  placeholder,
  disabled = false,
  textareaRef,
  onBlur,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "aria-required": ariaRequired,
  demoMode = false,
}: VoiceInputProps) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const router = useRouter();
  const [elapsedMs, setElapsedMs] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const supportStatus: SupportStatus = useSyncExternalStore(
    () => () => {},
    () => (demoMode ? "supported" : detectSupport().supported ? "supported" : "unsupported"),
    () => "unknown",
  );

  const textareaElementRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const demoTimeoutRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef(0);
  const elapsedRef = useRef(0);
  const selectedMimeTypeRef = useRef<string | null>(null);
  const stoppedByCancelRef = useRef(false);
  const sizeExceededRef = useRef(false);
  const autoStoppedRef = useRef(false);
  const isRecordingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const mountedRef = useRef(false);
  const memoryConsentRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (demoTimeoutRef.current !== null) {
        window.clearTimeout(demoTimeoutRef.current);
        demoTimeoutRef.current = null;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      mediaRecorderRef.current = null;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  function setTextareaNode(node: HTMLTextAreaElement | null) {
    textareaElementRef.current = node;

    if (typeof textareaRef === "function") {
      textareaRef(node);
    } else if (textareaRef && typeof textareaRef === "object") {
      (textareaRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
    }
  }

  function readConsent(): boolean {
    if (memoryConsentRef.current) {
      return true;
    }

    try {
      return (
        window.localStorage.getItem(TRANSCRIPTION_CONSENT_STORAGE_KEY) ===
        TRANSCRIPTION_CONSENT_VALUE
      );
    } catch {
      return false;
    }
  }

  function persistConsent(): void {
    memoryConsentRef.current = true;
    try {
      window.localStorage.setItem(TRANSCRIPTION_CONSENT_STORAGE_KEY, TRANSCRIPTION_CONSENT_VALUE);
    } catch {
      // localStorage indisponível: consentimento mantido apenas em memória nesta página.
    }
  }

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function cleanupCapture() {
    clearTimer();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    isRecordingRef.current = false;
  }

  function insertTranscription(rawText: string, options: { autoStopped?: boolean } = {}) {
    const textarea = textareaElementRef.current;
    const currentValue = textarea?.value ?? value;
    const trimmedText = rawText.trim();

    if (!trimmedText) {
      setPhase("error");
      setErrorMessage("Não foi possível entender o áudio. Grave novamente e tente outra vez.");
      return;
    }

    const limit =
      Number.isFinite(maxLength) && maxLength > 0 ? maxLength : Number.POSITIVE_INFINITY;
    const isFocused =
      typeof document !== "undefined" && textarea !== null && document.activeElement === textarea;
    const hasSelection =
      textarea !== null &&
      typeof textarea.selectionStart === "number" &&
      typeof textarea.selectionEnd === "number" &&
      textarea.selectionStart !== textarea.selectionEnd;
    const useCursor = Boolean(textarea && (isFocused || hasSelection));
    const selectionStart =
      useCursor && typeof textarea?.selectionStart === "number"
        ? textarea.selectionStart
        : currentValue.length;
    const selectionEnd =
      useCursor && typeof textarea?.selectionEnd === "number"
        ? textarea.selectionEnd
        : selectionStart;
    const start = Math.max(0, Math.min(selectionStart, currentValue.length));
    const end = Math.max(start, Math.min(selectionEnd, currentValue.length));
    const selectedLength = end - start;
    const remaining = limit - (currentValue.length - selectedLength);

    if (remaining <= 0) {
      setPhase("error");
      setErrorMessage(
        "Limite de caracteres do campo atingido. A transcrição não foi inserida; revise o texto.",
      );
      return;
    }

    const before = currentValue.slice(0, start);
    const after = currentValue.slice(end);
    let separator = "";

    if (before.length > 0 && !/\s$/.test(before) && !/^\s/.test(trimmedText)) {
      separator = " ";
    }

    if (separator.length >= remaining) {
      separator = "";
    }

    const availableForText = Math.max(0, remaining - separator.length);

    if (availableForText <= 0) {
      setPhase("error");
      setErrorMessage(
        "Limite de caracteres do campo atingido. A transcrição não foi inserida; revise o texto.",
      );
      return;
    }

    const inserted = trimmedText.slice(0, availableForText);
    const truncated = inserted.length < trimmedText.length;
    const nextValue = before + separator + inserted + after;
    const cursor = before.length + separator.length + inserted.length;

    onChange(nextValue);
    setElapsedMs(0);
    setErrorMessage(null);
    setPhase("success");

    const prefix = options.autoStopped ? "Limite de 2 minutos atingido. " : "";
    setFeedback(
      truncated
        ? `${prefix}Limite de caracteres do campo atingido. Parte da transcrição foi inserida; revise o texto.`
        : `${prefix}Texto transcrito inserido no campo. Revise antes de enviar.`,
    );

    if (textarea) {
      const moveCursor = () => {
        textarea.focus();
        try {
          textarea.setSelectionRange(cursor, cursor);
        } catch {
          // Alguns ambientes não suportam seleção programática.
        }
      };

      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(moveCursor);
      } else {
        moveCursor();
      }
    }
  }

  async function sendForTranscription(
    blob: Blob,
    durationMs: number,
    mimeType: string,
  ): Promise<void> {
    setPhase("processing");
    setFeedback(null);
    setErrorMessage(null);
    isProcessingRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 65_000);

    try {
      const extension = getTranscriptionExtension(mimeType) ?? "webm";
      const formData = new FormData();
      formData.append("file", blob, `audio.${extension}`);
      formData.append("condominiumId", condominiumId);
      formData.append("durationMs", String(Math.round(durationMs)));

      const response = await fetch("/api/transcriptions", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      let payload: Record<string, unknown> | null = null;
      try {
        payload = (await response.json()) as Record<string, unknown>;
      } catch {
        payload = null;
      }

      if (!mountedRef.current) {
        return;
      }

      if (response.status === 401) {
        const nextPath =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : "/painel";
        router.push(`/login?next=${encodeURIComponent(nextPath)}`);
        return;
      }

      if (!response.ok) {
        const serverMessage =
          typeof payload?.message === "string" && payload.message.trim().length > 0
            ? payload.message
            : fallbackResponseMessage(response.status);
        setPhase("error");
        setErrorMessage(serverMessage);
        return;
      }

      const text = typeof payload?.text === "string" ? payload.text.trim() : "";
      if (!text) {
        setPhase("error");
        setErrorMessage("Não foi possível entender o áudio. Grave novamente e tente outra vez.");
        return;
      }

      insertTranscription(text, { autoStopped: autoStoppedRef.current });
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }

      if (
        error &&
        typeof error === "object" &&
        (error as { name?: string }).name === "AbortError"
      ) {
        setPhase("error");
        setErrorMessage(
          "Não foi possível transcrever o áudio agora. Tente novamente em instantes.",
        );
        return;
      }

      setPhase("error");
      setErrorMessage(
        "Não foi possível enviar o áudio agora. Verifique sua conexão e tente novamente.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      isProcessingRef.current = false;
    }
  }

  function handleRecorderStopped(recorder: MediaRecorder, elapsed: number) {
    cleanupCapture();

    if (!mountedRef.current) {
      return;
    }

    if (stoppedByCancelRef.current) {
      chunksRef.current = [];
      setPhase("idle");
      setElapsedMs(0);
      setFeedback(null);
      setErrorMessage(null);
      return;
    }

    if (sizeExceededRef.current) {
      chunksRef.current = [];
      setPhase("error");
      setErrorMessage("O áudio excede o tamanho máximo permitido. Grave um trecho mais curto.");
      return;
    }

    const chunks = chunksRef.current;
    chunksRef.current = [];

    if (elapsed < TRANSCRIPTION_MIN_DURATION_MS) {
      setPhase("error");
      setErrorMessage("Gravação muito curta. Grave novamente e tente outra vez.");
      return;
    }

    const mimeType = recorder.mimeType || selectedMimeTypeRef.current || "audio/webm";

    if (!getTranscriptionExtension(mimeType)) {
      setPhase("error");
      setErrorMessage("Formato de áudio não suportado. Tente novamente.");
      return;
    }

    const blob = new Blob(chunks, { type: mimeType });

    if (blob.size < TRANSCRIPTION_MIN_AUDIO_BYTES) {
      setPhase("error");
      setErrorMessage("Áudio vazio ou muito curto. Grave novamente e tente outra vez.");
      return;
    }

    if (blob.size > TRANSCRIPTION_MAX_AUDIO_BYTES) {
      setPhase("error");
      setErrorMessage("O áudio excede o tamanho máximo permitido. Grave um trecho mais curto.");
      return;
    }

    void sendForTranscription(blob, elapsed, mimeType);
  }

  function startTimer() {
    clearTimer();
    autoStoppedRef.current = false;
    timerRef.current = window.setInterval(() => {
      const elapsed = Math.min(
        TRANSCRIPTION_MAX_DURATION_MS,
        Math.max(0, Date.now() - startedAtRef.current),
      );
      elapsedRef.current = elapsed;
      if (mountedRef.current) {
        setElapsedMs(elapsed);
      }
      if (elapsed >= TRANSCRIPTION_MAX_DURATION_MS && !autoStoppedRef.current) {
        autoStoppedRef.current = true;
        setFeedback(MAX_AUDIO_DURATION_MESSAGE);
        stopCurrentRecording(false);
      }
    }, 250);
  }

  function beginDemoRecording() {
    isRecordingRef.current = true;
    stoppedByCancelRef.current = false;
    sizeExceededRef.current = false;
    startedAtRef.current = Date.now();
    elapsedRef.current = 0;
    setElapsedMs(0);
    setFeedback(null);
    setErrorMessage(null);
    setPhase("recording");
    startTimer();
  }

  async function beginCapture() {
    if (disabled || isRecordingRef.current || isProcessingRef.current) {
      return;
    }

    if (demoMode) {
      beginDemoRecording();
      return;
    }

    const support = detectSupport();
    if (!support.supported || !support.mimeType) {
      setPhase("error");
      setErrorMessage(
        "Ditado por voz indisponível neste navegador. Continue digitando normalmente.",
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }
      setPhase("error");
      setErrorMessage(microphoneErrorMessage(error));
      return;
    }

    if (!mountedRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const negotiated = detectSupport();
    const mimeType = negotiated.mimeType ?? support.mimeType;
    let recorder: MediaRecorder;

    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: TRANSCRIPTION_AUDIO_BITS_PER_SECOND,
      });
    } catch {
      try {
        recorder = new MediaRecorder(stream, { mimeType });
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        setPhase("error");
        setErrorMessage(
          "Não foi possível iniciar a gravação. Tente novamente ou continue digitando.",
        );
        return;
      }
    }

    streamRef.current = stream;
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];
    selectedMimeTypeRef.current = mimeType;
    stoppedByCancelRef.current = false;
    sizeExceededRef.current = false;
    startedAtRef.current = Date.now();
    elapsedRef.current = 0;
    autoStoppedRef.current = false;
    isRecordingRef.current = true;
    setElapsedMs(0);
    setFeedback(null);
    setErrorMessage(null);
    setPhase("recording");

    recorder.ondataavailable = (event) => {
      const data = event.data;
      if (!data || data.size === 0) {
        return;
      }
      chunksRef.current.push(data);
      const total = chunksRef.current.reduce((sum, chunk) => sum + chunk.size, 0);
      if (total > TRANSCRIPTION_MAX_AUDIO_BYTES) {
        sizeExceededRef.current = true;
        stopCurrentRecording(false);
      }
    };

    recorder.onerror = () => {
      cleanupCapture();
      if (!mountedRef.current) {
        return;
      }
      setPhase("error");
      setErrorMessage("Não foi possível gravar o áudio. Tente novamente ou continue digitando.");
    };

    recorder.onstop = () => {
      const elapsed = Math.min(
        TRANSCRIPTION_MAX_DURATION_MS,
        Math.max(0, Date.now() - startedAtRef.current),
      );
      elapsedRef.current = elapsed;
      if (mountedRef.current) {
        setElapsedMs(elapsed);
      }
      handleRecorderStopped(recorder, elapsed);
    };

    try {
      recorder.start();
    } catch {
      cleanupCapture();
      setPhase("error");
      setErrorMessage(
        "Não foi possível iniciar a gravação. Tente novamente ou continue digitando.",
      );
      return;
    }

    startTimer();
  }

  function stopCurrentRecording(cancelled: boolean) {
    if (!isRecordingRef.current) {
      return;
    }

    isRecordingRef.current = false;

    if (demoMode) {
      clearTimer();
      if (cancelled) {
        stoppedByCancelRef.current = true;
        setPhase("idle");
        setElapsedMs(0);
        setFeedback(null);
        setErrorMessage(null);
        return;
      }

      const elapsed = Math.min(
        TRANSCRIPTION_MAX_DURATION_MS,
        Math.max(TRANSCRIPTION_MIN_DURATION_MS, Date.now() - startedAtRef.current),
      );
      elapsedRef.current = elapsed;
      setElapsedMs(elapsed);
      setPhase("processing");
      isProcessingRef.current = true;
      const timeout = window.setTimeout(() => {
        demoTimeoutRef.current = null;
        if (!mountedRef.current) {
          return;
        }
        isProcessingRef.current = false;
        insertTranscription(DEMO_TRANSCRIPTION, { autoStopped: autoStoppedRef.current });
      }, 300);
      demoTimeoutRef.current = timeout;
      return;
    }

    if (cancelled) {
      stoppedByCancelRef.current = true;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      cleanupCapture();
      if (cancelled) {
        setPhase("idle");
        setElapsedMs(0);
        setFeedback(null);
        setErrorMessage(null);
      }
      return;
    }

    try {
      recorder.stop();
    } catch {
      cleanupCapture();
      if (!mountedRef.current) {
        return;
      }
      if (stoppedByCancelRef.current) {
        setPhase("idle");
        setElapsedMs(0);
      } else {
        setPhase("error");
        setErrorMessage("Não foi possível finalizar a gravação. Tente novamente.");
      }
    }
  }

  function handleMicrophoneClick() {
    if (disabled || isRecordingRef.current || isProcessingRef.current) {
      return;
    }

    if (!readConsent()) {
      setConsentOpen(true);
      return;
    }

    void beginCapture();
  }

  function handleConsentAccept() {
    persistConsent();
    setConsentOpen(false);
    void beginCapture();
  }

  const isRecording = phase === "recording";
  const isProcessing = phase === "processing";
  const isUnsupported = supportStatus === "unsupported";
  const isBusy = isRecording || isProcessing;
  const microphoneLabel = isRecording
    ? "Parar gravação"
    : phase === "error"
      ? `Tentar ditar novamente em ${label}`
      : `Ditar por voz em ${label}`;
  const statusText = isRecording
    ? "Gravando áudio..."
    : isProcessing
      ? "Transcrevendo áudio..."
      : feedback;

  return (
    <div className="flex flex-col gap-1.5" data-slot="voice-input">
      <Textarea
        id={id}
        name={name}
        ref={setTextareaNode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        rows={rows}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-required={ariaRequired}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {isRecording ? (
            <>
              <span className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1 text-xs font-medium text-destructive-strong">
                <span
                  className="size-2 animate-pulse rounded-full bg-destructive"
                  aria-hidden="true"
                />
                <span
                  className="tabular-nums"
                  aria-label={`Tempo de gravação: ${formatElapsed(elapsedMs)}`}
                >
                  {formatElapsed(elapsedMs)}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11"
                onClick={() => stopCurrentRecording(false)}
                aria-label="Parar gravação"
                title="Parar gravação e transcrever"
              >
                <Square className="size-4" aria-hidden="true" />
                Parar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11"
                onClick={() => stopCurrentRecording(true)}
                aria-label="Cancelar gravação"
                title="Cancelar gravação e descartar o áudio"
              >
                <X className="size-4" aria-hidden="true" />
                Cancelar
              </Button>
            </>
          ) : isProcessing ? (
            <Button type="button" variant="outline" className="h-11" disabled aria-busy="true">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Transcrevendo...
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              onClick={handleMicrophoneClick}
              disabled={disabled || isUnsupported || isBusy}
              aria-label={microphoneLabel}
              title={
                isUnsupported ? "Ditado por voz indisponível neste navegador" : microphoneLabel
              }
            >
              <Mic className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {!isUnsupported ? (
          <p className="text-xs text-muted-foreground">{PRIVACY_NOTICE}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Ditado por voz indisponível neste navegador. Continue digitando normalmente.
          </p>
        )}
      </div>

      {statusText ? (
        <p
          role="status"
          aria-live="polite"
          aria-busy={isBusy || undefined}
          className="text-xs text-muted-foreground"
        >
          {statusText}
        </p>
      ) : null}

      {errorMessage ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Dialog
        open={consentOpen}
        onOpenChange={(next) => {
          setConsentOpen(next);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{CONSENT_TITLE}</DialogTitle>
            <DialogDescription>
              {PRIVACY_NOTICE} O áudio é enviado à OpenAI apenas para transcrição em português do
              Brasil e não é usado para outros fins. A transcrição não é salva no servidor e fica
              editável no campo, sem envio automático do formulário. Você pode continuar digitando
              normalmente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConsentOpen(false)}
              className="h-11 sm:h-10"
            >
              Cancelar
            </Button>
            <Button type="button" onClick={handleConsentAccept} className="h-11 sm:h-10">
              Aceitar e gravar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

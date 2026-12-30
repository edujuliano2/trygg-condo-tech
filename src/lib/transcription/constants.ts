/**
 * Constantes compartilhadas (cliente/servidor) do Incremento 6 — Entrada por Voz.
 * Sem dependências de servidor; usadas pelo endpoint e pelo componente VoiceInput.
 */

export const TRANSCRIPTION_MAX_AUDIO_BYTES = 4_000_000;
export const TRANSCRIPTION_MIN_AUDIO_BYTES = 1024;
export const TRANSCRIPTION_MAX_DURATION_MS = 120_000;
export const TRANSCRIPTION_MIN_DURATION_MS = 500;
export const TRANSCRIPTION_AUDIO_BITS_PER_SECOND = 64_000;
export const TRANSCRIPTION_CONSENT_STORAGE_KEY = "trygg:voice-consent:v1";
export const TRANSCRIPTION_CONSENT_VALUE = "accepted";

export const TRANSCRIPTION_PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/mp4;codecs=mp4a.40.2",
] as const;

export const TRANSCRIPTION_MIME_EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

export function normalizeAudioMimeType(value: string): string {
  return (value.split(";")[0] ?? "").trim().toLowerCase();
}

export function getTranscriptionExtension(mimeType: string): string | null {
  return TRANSCRIPTION_MIME_EXTENSIONS[normalizeAudioMimeType(mimeType)] ?? null;
}

export function isAllowedTranscriptionMimeType(mimeType: string): boolean {
  return getTranscriptionExtension(mimeType) !== null;
}

export function isValidTranscriptionDurationMs(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= TRANSCRIPTION_MIN_DURATION_MS &&
    value <= TRANSCRIPTION_MAX_DURATION_MS
  );
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) {
    return false;
  }

  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) {
      return false;
    }
  }

  return true;
}

/**
 * Verificação leve de assinatura do container (defesa em profundidade).
 * Não substitui a validação do provedor, mas rejeita arquivos claramente falsos.
 */
export function hasValidAudioSignature(bytes: Uint8Array, mimeType: string): boolean {
  const normalized = normalizeAudioMimeType(mimeType);

  if (normalized === "audio/webm") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }

  if (normalized === "audio/ogg") {
    return matchesAscii(bytes, 0, "OggS");
  }

  if (normalized === "audio/mp4" || normalized === "audio/m4a" || normalized === "audio/x-m4a") {
    return matchesAscii(bytes, 4, "ftyp");
  }

  if (normalized === "audio/wav" || normalized === "audio/x-wav") {
    return matchesAscii(bytes, 0, "RIFF") && matchesAscii(bytes, 8, "WAVE");
  }

  if (normalized === "audio/mpeg") {
    return (
      matchesAscii(bytes, 0, "ID3") ||
      (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
    );
  }

  return false;
}

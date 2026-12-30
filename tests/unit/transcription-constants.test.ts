import { describe, expect, it } from "vitest";

import {
  getTranscriptionExtension,
  hasValidAudioSignature,
  isAllowedTranscriptionMimeType,
  isValidTranscriptionDurationMs,
  normalizeAudioMimeType,
  TRANSCRIPTION_MAX_AUDIO_BYTES,
  TRANSCRIPTION_MAX_DURATION_MS,
} from "@/lib/transcription/constants";

function signatureBytes(prefix: number[], total = 2048): Uint8Array {
  const bytes = new Uint8Array(total);
  prefix.forEach((value, index) => {
    bytes[index] = value;
  });
  return bytes;
}

describe("constantes/validação de transcrição", () => {
  it("normaliza MIME com codecs e resolve extensão canônica", () => {
    expect(normalizeAudioMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(getTranscriptionExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(getTranscriptionExtension("audio/ogg;codecs=opus")).toBe("ogg");
    expect(getTranscriptionExtension("audio/mp4")).toBe("mp4");
    expect(getTranscriptionExtension("audio/x-m4a")).toBe("m4a");
    expect(getTranscriptionExtension("audio/mpeg")).toBe("mp3");
    expect(getTranscriptionExtension("audio/wav")).toBe("wav");
    expect(getTranscriptionExtension("text/plain")).toBeNull();
    expect(isAllowedTranscriptionMimeType("audio/webm;codecs=opus")).toBe(true);
    expect(isAllowedTranscriptionMimeType("audio/flac")).toBe(false);
  });

  it("valida duração entre 500 ms e 2 minutos e teto técnico de 4 MB", () => {
    expect(isValidTranscriptionDurationMs(500)).toBe(true);
    expect(isValidTranscriptionDurationMs(120000)).toBe(true);
    expect(isValidTranscriptionDurationMs(499)).toBe(false);
    expect(isValidTranscriptionDurationMs(120001)).toBe(false);
    expect(isValidTranscriptionDurationMs(1000.5)).toBe(false);
    expect(isValidTranscriptionDurationMs(Number.NaN)).toBe(false);
    expect(TRANSCRIPTION_MAX_DURATION_MS).toBe(120000);
    expect(TRANSCRIPTION_MAX_AUDIO_BYTES).toBe(4000000);
  });

  it("confere assinaturas básicas dos containers suportados", () => {
    expect(hasValidAudioSignature(signatureBytes([0x1a, 0x45, 0xdf, 0xa3]), "audio/webm")).toBe(
      true,
    );
    expect(
      hasValidAudioSignature(signatureBytes([0x4f, 0x67, 0x67, 0x53]), "audio/ogg;codecs=opus"),
    ).toBe(true);
    expect(
      hasValidAudioSignature(signatureBytes([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]), "audio/mp4"),
    ).toBe(true);
    expect(
      hasValidAudioSignature(
        signatureBytes([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
        "audio/wav",
      ),
    ).toBe(true);
    expect(hasValidAudioSignature(signatureBytes([0x49, 0x44, 0x33]), "audio/mpeg")).toBe(true);
    expect(hasValidAudioSignature(signatureBytes([0xff, 0xfb, 0x90]), "audio/mpeg")).toBe(true);
    expect(hasValidAudioSignature(signatureBytes([1, 2, 3, 4]), "audio/webm")).toBe(false);
    expect(hasValidAudioSignature(signatureBytes([1, 2, 3, 4]), "text/plain")).toBe(false);
  });
});

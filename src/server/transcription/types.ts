export type TranscriptionErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "INVALID_REQUEST"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "AUDIO_INVALID"
  | "EMPTY_TRANSCRIPTION"
  | "AI_USAGE_LIMIT_EXCEEDED"
  | "AI_NOT_CONFIGURED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "SERVICE_UNAVAILABLE";

export interface TranscriptionSuccess {
  ok: true;
  text: string;
}

export interface TranscriptionFailure {
  ok: false;
  status: number;
  code: TranscriptionErrorCode;
  message: string;
}

export type TranscriptionOutcome = TranscriptionSuccess | TranscriptionFailure;

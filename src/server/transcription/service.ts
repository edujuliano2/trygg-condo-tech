import "server-only";

import { getTranscriptionAiConfig, type TranscriptionAiConfig } from "@/lib/ai/config";
import { logger, describeError } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getTranscriptionExtension,
  isValidTranscriptionDurationMs,
  normalizeAudioMimeType,
  TRANSCRIPTION_MAX_DURATION_MS,
  TRANSCRIPTION_MIN_DURATION_MS,
} from "@/lib/transcription/constants";
import { getAiProvider, isAiConfigured } from "@/server/ai/provider";
import { AiProviderError, type AiProvider } from "@/server/ai/provider/types";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import type { TranscriptionOutcome } from "@/server/transcription/types";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const TRANSCRIPTION_MESSAGES = {
  NOT_CONFIGURED: "O ditado por voz não está configurado neste ambiente.",
  PROVIDER_UNAVAILABLE: "Não foi possível transcrever o áudio agora. Tente novamente em instantes.",
  EMPTY_TRANSCRIPTION: "Não foi possível entender o áudio. Grave novamente e tente outra vez.",
  AUDIO_INVALID: "Áudio inválido. Grave novamente e tente outra vez.",
  UNSUPPORTED_MEDIA_TYPE: "Formato de áudio não suportado. Tente novamente.",
  FILE_TOO_LARGE: "O áudio excede o tamanho máximo permitido. Grave um trecho mais curto.",
  INVALID_DURATION: "Duração do áudio inválida. Grave novamente e tente outra vez.",
  SERVICE_UNAVAILABLE: "Não foi possível concluir a operação agora. Tente novamente em instantes.",
  INVALID_REQUEST: "Requisição inválida.",
  UNAUTHENTICATED: "Sua sessão expirou. Entre novamente.",
  FORBIDDEN: "Não foi possível concluir a operação.",
} as const;

export interface TranscriptionServiceDependencies {
  provider?: AiProvider;
  config?: TranscriptionAiConfig;
}

export interface TranscribeAudioParams {
  supabase: ServerSupabaseClient;
  condominiumId: string;
  userId: string;
  organizationId: string;
  audio: Uint8Array;
  mimeType: string;
  durationMs: number;
  dependencies?: TranscriptionServiceDependencies;
}

function providerErrorCode(error: unknown): string {
  return error instanceof AiProviderError ? error.code : "provider_error";
}

function providerFailureStatus(error: unknown): "error" | "timeout" {
  return error instanceof AiProviderError && error.kind === "timeout" ? "timeout" : "error";
}

function clampDurationMs(value: number): number {
  return Math.min(TRANSCRIPTION_MAX_DURATION_MS, Math.max(TRANSCRIPTION_MIN_DURATION_MS, value));
}

async function finalizeUsage(params: {
  supabase: ServerSupabaseClient;
  usageId: string;
  status: "success" | "error" | "timeout";
  errorCode?: string | null;
  provider?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationMs?: number | null;
}): Promise<void> {
  try {
    await params.supabase.rpc("finalize_transcription", {
      p_usage_id: params.usageId,
      p_status: params.status,
      p_error_code: params.errorCode ?? null,
      p_provider: params.provider ?? null,
      p_model: params.model ?? null,
      p_input_tokens:
        typeof params.inputTokens === "number" && params.inputTokens >= 0
          ? params.inputTokens
          : null,
      p_output_tokens:
        typeof params.outputTokens === "number" && params.outputTokens >= 0
          ? params.outputTokens
          : null,
      p_duration_ms:
        typeof params.durationMs === "number" &&
        params.durationMs >= TRANSCRIPTION_MIN_DURATION_MS &&
        params.durationMs <= TRANSCRIPTION_MAX_DURATION_MS
          ? params.durationMs
          : null,
    });
  } catch (error) {
    logger.warn("transcription.finalize_usage_failed", describeError(error));
  }
}

async function auditProviderFailure(params: {
  userId: string;
  organizationId: string;
  stage: "provider" | "response";
  errorCode: string;
}): Promise<void> {
  await writeAuditLog({
    actorUserId: params.userId,
    organizationId: params.organizationId,
    action: AUDIT_ACTIONS.AI_PROVIDER_FAILED,
    resourceType: "transcription",
    resourceId: null,
    metadata: {
      feature: "transcription",
      stage: params.stage,
      error_code: params.errorCode,
    },
  });
}

/**
 * Transcreve áudio em memória via OpenAI (sem persistência de áudio/transcrição).
 * Fluxo: validação defensiva → configuração/provider → reserva de limite →
 * transcrição → finalização de consumo → resposta controlada.
 */
export async function transcribeAudio(
  params: TranscribeAudioParams,
): Promise<TranscriptionOutcome> {
  const config = params.dependencies?.config ?? getTranscriptionAiConfig();
  const provider = params.dependencies?.provider ?? (isAiConfigured() ? getAiProvider() : null);

  if (!provider) {
    return {
      ok: false,
      status: 503,
      code: "AI_NOT_CONFIGURED",
      message: TRANSCRIPTION_MESSAGES.NOT_CONFIGURED,
    };
  }

  if (!isValidTranscriptionDurationMs(params.durationMs)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: TRANSCRIPTION_MESSAGES.INVALID_DURATION,
    };
  }

  const extension = getTranscriptionExtension(params.mimeType);
  if (!extension) {
    return {
      ok: false,
      status: 415,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: TRANSCRIPTION_MESSAGES.UNSUPPORTED_MEDIA_TYPE,
    };
  }

  let reservation: Record<string, unknown>;
  try {
    const { data, error } = await params.supabase.rpc("reserve_transcription", {
      p_condominium_id: params.condominiumId,
      p_audio_duration_ms: params.durationMs,
      p_user_hour_limit: config.userHourlyLimit,
      p_org_month_minutes: config.orgMonthlyMinutes,
    });

    if (error || !data || typeof data !== "object") {
      logger.error("transcription.reserve_failed", {
        errorCode: "TRANSCRIPTION_RESERVE_FAILED",
        ...describeError(error),
      });
      return {
        ok: false,
        status: 503,
        code: "SERVICE_UNAVAILABLE",
        message: TRANSCRIPTION_MESSAGES.SERVICE_UNAVAILABLE,
      };
    }

    reservation = data as Record<string, unknown>;
  } catch (error) {
    logger.error("transcription.reserve_exception", {
      errorCode: "TRANSCRIPTION_RESERVE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: TRANSCRIPTION_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  if (reservation.allowed !== true) {
    const scope = reservation.scope === "org_month" ? "org_month" : "user_hour";
    const limit = Number(reservation.limit ?? 0);
    const used = Number(reservation.used ?? 0);
    const retryAfter = Number(reservation.retry_after_seconds ?? 0);

    await writeAuditLog({
      actorUserId: params.userId,
      organizationId: params.organizationId,
      action: AUDIT_ACTIONS.AI_USAGE_LIMIT_EXCEEDED,
      resourceType: "transcription",
      resourceId: null,
      metadata: { feature: "transcription", scope, limit, used },
    });

    const message =
      scope === "org_month"
        ? `Limite de minutos de transcrição da organização atingido neste mês (${used}/${limit} min). Tente novamente no próximo mês.`
        : `Limite de transcrições atingido nesta hora (${used}/${limit}).${
            retryAfter > 0
              ? ` Tente novamente em cerca de ${Math.ceil(retryAfter / 60)} minuto(s).`
              : " Tente novamente mais tarde."
          }`;

    return {
      ok: false,
      status: 429,
      code: "AI_USAGE_LIMIT_EXCEEDED",
      message,
    };
  }

  const usageId = typeof reservation.usage_id === "string" ? reservation.usage_id : null;
  if (!usageId) {
    return {
      ok: false,
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: TRANSCRIPTION_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  let transcriptionResult: Awaited<ReturnType<AiProvider["transcribeAudio"]>>;
  try {
    transcriptionResult = await provider.transcribeAudio({
      audio: params.audio,
      filename: `audio.${extension}`,
      mimeType: normalizeAudioMimeType(params.mimeType),
      language: "pt",
    });
  } catch (error) {
    const code = providerErrorCode(error);
    const status = providerFailureStatus(error);
    const isNotConfigured = error instanceof AiProviderError && error.kind === "not_configured";

    logger.warn("transcription.provider_failed", {
      errorCode: code,
      condominiumId: params.condominiumId,
      action: "transcription_provider",
    });
    await finalizeUsage({
      supabase: params.supabase,
      usageId,
      status,
      errorCode: code,
      provider: provider.name,
      model: config.model,
      durationMs: null,
    });
    await auditProviderFailure({
      userId: params.userId,
      organizationId: params.organizationId,
      stage: "provider",
      errorCode: code,
    });

    return {
      ok: false,
      status: 503,
      code: isNotConfigured ? "AI_NOT_CONFIGURED" : "AI_PROVIDER_UNAVAILABLE",
      message: isNotConfigured
        ? TRANSCRIPTION_MESSAGES.NOT_CONFIGURED
        : TRANSCRIPTION_MESSAGES.PROVIDER_UNAVAILABLE,
    };
  }

  const text = transcriptionResult.text.trim();
  const audioSeconds = transcriptionResult.usage?.audioSeconds;
  const reconciledDurationMs =
    typeof audioSeconds === "number" && Number.isFinite(audioSeconds) && audioSeconds > 0
      ? clampDurationMs(Math.round(audioSeconds * 1000))
      : params.durationMs;

  if (!text) {
    await finalizeUsage({
      supabase: params.supabase,
      usageId,
      status: "error",
      errorCode: "empty_transcription",
      provider: provider.name,
      model: transcriptionResult.model || config.model,
      inputTokens: transcriptionResult.usage?.inputTokens ?? null,
      outputTokens: transcriptionResult.usage?.outputTokens ?? null,
      durationMs: reconciledDurationMs,
    });
    await auditProviderFailure({
      userId: params.userId,
      organizationId: params.organizationId,
      stage: "response",
      errorCode: "empty_transcription",
    });
    return {
      ok: false,
      status: 422,
      code: "EMPTY_TRANSCRIPTION",
      message: TRANSCRIPTION_MESSAGES.EMPTY_TRANSCRIPTION,
    };
  }

  await finalizeUsage({
    supabase: params.supabase,
    usageId,
    status: "success",
    provider: provider.name,
    model: transcriptionResult.model || config.model,
    inputTokens: transcriptionResult.usage?.inputTokens ?? null,
    outputTokens: transcriptionResult.usage?.outputTokens ?? null,
    durationMs: reconciledDurationMs,
  });

  return { ok: true, text };
}

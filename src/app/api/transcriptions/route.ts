import { getActionAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { describeError, logger } from "@/lib/logger";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import {
  getTranscriptionExtension,
  hasValidAudioSignature,
  isValidTranscriptionDurationMs,
  normalizeAudioMimeType,
  TRANSCRIPTION_MAX_AUDIO_BYTES,
  TRANSCRIPTION_MIN_AUDIO_BYTES,
} from "@/lib/transcription/constants";
import { documentUuidSchema } from "@/lib/validation/document";
import { transcribeAudio, TRANSCRIPTION_MESSAGES } from "@/server/transcription/service";
import type { TranscriptionErrorCode } from "@/server/transcription/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_MULTIPART_OVERHEAD_BYTES = 70_000;

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function errorResponse(
  status: number,
  code: TranscriptionErrorCode,
  message: string,
  extraHeaders?: Record<string, string>,
): Response {
  return jsonResponse({ ok: false, code, message }, status, extraHeaders);
}

function methodNotAllowed(): Response {
  return errorResponse(405, "METHOD_NOT_ALLOWED", "Método não permitido.", { Allow: "POST" });
}

export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;

async function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  condominiumId: string;
}): Promise<void> {
  logger.warn("security.access_denied", {
    userId: params.actorUserId,
    organizationId: params.organizationId,
    action: "transcribe_audio",
    errorCode: "NOT_FOUND",
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    organizationId: params.organizationId,
    action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
    resourceType: "condominium",
    resourceId: params.condominiumId,
    metadata: {
      operation: "transcribe_audio",
      attempted_resource_type: "condominium",
      attempted_resource_id: params.condominiumId,
      reason: "not_found_or_forbidden",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await getActionAuthContext();

  if (!auth.ok) {
    const isUnauthenticated = auth.error.code === "UNAUTHENTICATED";
    return errorResponse(
      isUnauthenticated ? 401 : 403,
      isUnauthenticated ? "UNAUTHENTICATED" : "FORBIDDEN",
      isUnauthenticated ? TRANSCRIPTION_MESSAGES.UNAUTHENTICATED : TRANSCRIPTION_MESSAGES.FORBIDDEN,
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (
      Number.isFinite(contentLength) &&
      contentLength > TRANSCRIPTION_MAX_AUDIO_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
    ) {
      return errorResponse(413, "FILE_TOO_LARGE", TRANSCRIPTION_MESSAGES.FILE_TOO_LARGE);
    }
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return errorResponse(400, "INVALID_REQUEST", TRANSCRIPTION_MESSAGES.INVALID_REQUEST);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", TRANSCRIPTION_MESSAGES.INVALID_REQUEST);
  }

  const file = formData.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return errorResponse(400, "INVALID_REQUEST", TRANSCRIPTION_MESSAGES.INVALID_REQUEST);
  }

  const condominiumIdResult = documentUuidSchema.safeParse(formData.get("condominiumId"));
  if (!condominiumIdResult.success) {
    return errorResponse(400, "VALIDATION_ERROR", TRANSCRIPTION_MESSAGES.INVALID_REQUEST);
  }

  const durationRaw = formData.get("durationMs");
  const durationMs =
    typeof durationRaw === "string" && /^\d+$/.test(durationRaw.trim())
      ? Number.parseInt(durationRaw.trim(), 10)
      : Number.NaN;

  if (!isValidTranscriptionDurationMs(durationMs)) {
    return errorResponse(400, "VALIDATION_ERROR", TRANSCRIPTION_MESSAGES.INVALID_DURATION);
  }

  const mimeType = normalizeAudioMimeType(file.type);
  const extension = getTranscriptionExtension(mimeType);

  if (!extension) {
    return errorResponse(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      TRANSCRIPTION_MESSAGES.UNSUPPORTED_MEDIA_TYPE,
    );
  }

  if (file.size > TRANSCRIPTION_MAX_AUDIO_BYTES) {
    return errorResponse(413, "FILE_TOO_LARGE", TRANSCRIPTION_MESSAGES.FILE_TOO_LARGE);
  }

  if (file.size < TRANSCRIPTION_MIN_AUDIO_BYTES) {
    return errorResponse(422, "AUDIO_INVALID", TRANSCRIPTION_MESSAGES.AUDIO_INVALID);
  }

  let audioBytes: Uint8Array;
  try {
    audioBytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return errorResponse(400, "INVALID_REQUEST", TRANSCRIPTION_MESSAGES.INVALID_REQUEST);
  }

  if (audioBytes.byteLength > TRANSCRIPTION_MAX_AUDIO_BYTES) {
    return errorResponse(413, "FILE_TOO_LARGE", TRANSCRIPTION_MESSAGES.FILE_TOO_LARGE);
  }

  if (audioBytes.byteLength < TRANSCRIPTION_MIN_AUDIO_BYTES) {
    return errorResponse(422, "AUDIO_INVALID", TRANSCRIPTION_MESSAGES.AUDIO_INVALID);
  }

  if (!hasValidAudioSignature(audioBytes, mimeType)) {
    return errorResponse(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      TRANSCRIPTION_MESSAGES.UNSUPPORTED_MEDIA_TYPE,
    );
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const condominiumId = condominiumIdResult.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        condominiumId,
      });
      return errorResponse(404, "NOT_FOUND", TRANSCRIPTION_MESSAGES.FORBIDDEN);
    }

    const outcome = await transcribeAudio({
      supabase: auth.supabase,
      condominiumId,
      userId,
      organizationId,
      audio: audioBytes,
      mimeType,
      durationMs,
    });

    if (!outcome.ok) {
      return errorResponse(outcome.status, outcome.code, outcome.message);
    }

    return jsonResponse({ text: outcome.text }, 200);
  } catch (error) {
    logger.error("transcription.route_failed", {
      errorCode: "TRANSCRIPTION_ROUTE_FAILED",
      condominiumId,
      ...describeError(error),
    });
    return errorResponse(503, "SERVICE_UNAVAILABLE", TRANSCRIPTION_MESSAGES.SERVICE_UNAVAILABLE);
  }
}

import "server-only";

import * as Sentry from "@sentry/nextjs";

import { toAppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuditAction } from "@/server/audit/events";

export interface AuditLogInput {
  actorUserId?: string | null;
  organizationId?: string | null;
  action: AuditAction;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}

const FORBIDDEN_METADATA_KEY = /password|senha|token|email|code|codigo|link|secret/i;

/**
 * Remove chaves potencialmente sensíveis de metadata (RN-12 / RI-11).
 */
function sanitizeMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!metadata) {
    return {};
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(metadata)) {
    if (FORBIDDEN_METADATA_KEY.test(key)) {
      continue;
    }

    if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
      sanitized[key] = value;
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === "string" || typeof item === "number" || typeof item === "boolean"
          ? item
          : null,
      );
    }
  }

  return sanitized;
}

/**
 * Registra evento de auditoria de sessão/perfil/segurança via cliente
 * administrativo (service_role). A escrita é aguardada; em falha, registra
 * log estruturado e Sentry (tag `audit_write_failed`) sem reverter a
 * operação já concluída (ADR-006 §3).
 */
export async function writeAuditLog(input: AuditLogInput): Promise<boolean> {
  try {
    const supabase = createSupabaseAdminClient();

    const { error } = await supabase.from("audit_logs").insert({
      actor_user_id: input.actorUserId ?? null,
      organization_id: input.organizationId ?? null,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId ?? null,
      metadata: sanitizeMetadata(input.metadata),
      request_id: input.requestId ?? null,
    });

    if (error) {
      throw error;
    }

    return true;
  } catch (error) {
    const appError = toAppError(error);

    logger.error("audit_write_failed", {
      action: input.action,
      userId: input.actorUserId ?? undefined,
      organizationId: input.organizationId ?? undefined,
      errorCode: appError.code,
      ...describeError(error),
    });

    try {
      Sentry.captureException(error, {
        tags: { audit_write_failed: "true", action: input.action },
      });
    } catch {
      // Sentry indisponível não deve impedir o retorno da operação principal.
    }

    return false;
  }
}

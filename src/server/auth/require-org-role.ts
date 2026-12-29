import "server-only";

import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { writeAuditLog } from "@/server/audit/audit-logger";
import type { AuthContext, OrgRole } from "@/server/auth/get-auth-context";

export interface RequireOrgRoleOptions {
  operation: string;
  resourceType: string;
  resourceId?: string | null;
}

/**
 * Verificação pura de papel na organização ativa do contexto.
 */
export function hasOrgRole(
  context: Pick<AuthContext, "organization" | "role">,
  organizationId: string,
  allowedRoles: readonly OrgRole[],
): boolean {
  return context.organization.id === organizationId && allowedRoles.includes(context.role);
}

/**
 * Valida que o usuário possui um dos papéis exigidos na organização.
 * Em negação: registra `security.role_denied` e lança AppError(ROLE_DENIED)
 * com mensagem genérica (ER-09).
 */
export async function requireOrgRole(
  context: AuthContext,
  organizationId: string,
  allowedRoles: readonly OrgRole[],
  options: RequireOrgRoleOptions,
): Promise<void> {
  if (hasOrgRole(context, organizationId, allowedRoles)) {
    return;
  }

  logger.warn("security.role_denied", {
    userId: context.user.id,
    organizationId: context.organization.id,
    action: options.operation,
    errorCode: "ROLE_DENIED",
  });

  await writeAuditLog({
    actorUserId: context.user.id,
    organizationId: context.organization.id,
    action: "security.role_denied",
    resourceType: options.resourceType,
    resourceId: options.resourceId ?? null,
    metadata: {
      operation: options.operation,
      required_role: allowedRoles[0] ?? "owner",
    },
  });

  throw new AppError("ROLE_DENIED");
}

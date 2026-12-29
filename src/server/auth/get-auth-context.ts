import "server-only";

import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { AppError, toAppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/utils";

export type OrgRole = "owner" | "member";

export interface MembershipRow {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
}

export interface OrganizationRow {
  id: string;
  name: string;
}

export interface AuthContext {
  user: User;
  membership: MembershipRow;
  organization: OrganizationRow;
  role: OrgRole;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function isOrgRole(value: unknown): value is OrgRole {
  return value === "owner" || value === "member";
}

/**
 * Carrega vínculo + organização do usuário autenticado via cliente
 * user-scoped (RLS limita aos próprios vínculos). Sem vínculo => erro
 * genérico (situação anômala dado o trigger de provisionamento).
 * Com múltiplos vínculos, usa o mais antigo de forma determinística e
 * registra aviso (seletor de organização fica para incremento futuro).
 */
export async function resolveAuthContext(
  supabase: ServerSupabaseClient,
  user: User,
): Promise<AuthContext> {
  const { data: membershipsData, error: membershipsError } = await supabase
    .from("organization_members")
    .select("id, organization_id, user_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(2);

  if (membershipsError) {
    logger.error("auth_context.membership_query_failed", {
      userId: user.id,
      errorCode: membershipsError.code,
      ...describeError(membershipsError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: membershipsError });
  }

  const memberships = (membershipsData ?? []) as unknown as MembershipRow[];

  if (memberships.length === 0) {
    logger.error("auth_context.no_membership", { userId: user.id });
    throw new AppError("NO_ORGANIZATION");
  }

  if (memberships.length > 1) {
    logger.warn("auth_context.multiple_memberships", { userId: user.id });
  }

  const membership = memberships[0];

  if (!membership || !isOrgRole(membership.role)) {
    logger.error("auth_context.invalid_membership", { userId: user.id });
    throw new AppError("NO_ORGANIZATION");
  }

  const { data: organizationData, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", membership.organization_id)
    .maybeSingle();

  if (organizationError) {
    logger.error("auth_context.organization_query_failed", {
      userId: user.id,
      organizationId: membership.organization_id,
      errorCode: organizationError.code,
      ...describeError(organizationError),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: organizationError });
  }

  const organization = organizationData as unknown as OrganizationRow | null;

  if (!organization || typeof organization.name !== "string") {
    logger.error("auth_context.organization_not_found", {
      userId: user.id,
      organizationId: membership.organization_id,
    });
    throw new AppError("NO_ORGANIZATION");
  }

  return {
    user,
    membership,
    organization,
    role: membership.role,
  };
}

/**
 * Contexto para layouts/páginas protegidas. Sem sessão => redireciona para
 * `/login?next=<caminho>` (ER-04).
 */
export async function getAuthContext(nextPath = "/painel"): Promise<AuthContext> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    const safeNext = safeRedirectPath(nextPath, "/painel");
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }

  return resolveAuthContext(supabase, data.user);
}

export type ActionAuthResult =
  | {
      ok: true;
      supabase: ServerSupabaseClient;
      context: AuthContext;
    }
  | {
      ok: false;
      error: AppError;
    };

/**
 * Contexto para Server Actions: não redireciona; retorna erro tipado
 * UNAUTHENTICATED/NO_ORGANIZATION para a ação responder de forma segura.
 */
export async function getActionAuthContext(): Promise<ActionAuthResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      return { ok: false, error: new AppError("UNAUTHENTICATED") };
    }

    const context = await resolveAuthContext(supabase, data.user);
    return { ok: true, supabase, context };
  } catch (error) {
    return { ok: false, error: toAppError(error) };
  }
}

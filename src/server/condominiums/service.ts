import "server-only";

import { AppError, mapDatabaseError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CONDOMINIUM_DUPLICATE_NAME_MESSAGE } from "@/lib/validation/condominium";

export interface CondominiumListItem {
  id: string;
  name: string;
  address: string | null;
  updated_at: string;
}

export interface CondominiumRow {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CondominiumPayload {
  name: string;
  address: string | null;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

interface DatabaseErrorLike {
  code?: string;
  message?: string;
}

/**
 * Mapeia erros do banco para AppError. Violação do índice único funcional
 * (organization_id, lower(btrim(name))) → erro de campo no nome (ER-08).
 */
function mapCondominiumError(error: DatabaseErrorLike, event: string): AppError {
  if (error.code === "23505") {
    const duplicate = new AppError("CONFLICT", {
      userMessage: CONDOMINIUM_DUPLICATE_NAME_MESSAGE,
      fieldErrors: { name: [CONDOMINIUM_DUPLICATE_NAME_MESSAGE] },
      cause: error,
    });
    logger.warn(event, { errorCode: duplicate.code });
    return duplicate;
  }

  const mapped = mapDatabaseError(error);
  const appError =
    mapped.code === "UNKNOWN" ? new AppError("SERVICE_UNAVAILABLE", { cause: error }) : mapped;

  if (appError.code === "FORBIDDEN" || appError.code === "VALIDATION_ERROR") {
    logger.warn(event, { errorCode: appError.code });
  } else {
    logger.error(event, { errorCode: appError.code, ...describeError(error) });
  }

  return appError;
}

/**
 * Lista os condomínios visíveis para a organização informada
 * (filtro explícito de tenant + RLS), ordenados por nome.
 */
export async function listCondominiums(
  supabase: ServerSupabaseClient,
  organizationId: string,
): Promise<CondominiumListItem[]> {
  const { data, error } = await supabase
    .from("condominiums")
    .select("id, name, address, updated_at")
    .eq("organization_id", organizationId)
    .order("name", { ascending: true });

  if (error) {
    throw mapCondominiumError(error, "condominium.list_failed");
  }

  return (data ?? []) as unknown as CondominiumListItem[];
}

/**
 * Busca um condomínio por id escopado à organização do usuário.
 * Retorna null quando não existe (ou pertence a outra organização).
 */
export async function getCondominiumById(
  supabase: ServerSupabaseClient,
  organizationId: string,
  id: string,
): Promise<CondominiumRow | null> {
  const { data, error } = await supabase
    .from("condominiums")
    .select("id, organization_id, name, address, created_by, created_at, updated_at")
    .eq("id", id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    throw mapCondominiumError(error, "condominium.load_failed");
  }

  if (!data) {
    return null;
  }

  return data as unknown as CondominiumRow;
}

/**
 * Cria condomínio na organização do contexto autenticado (nunca do cliente).
 * `created_by` usa default `auth.uid()` no banco; auditoria é atômica via trigger.
 */
export async function createCondominium(
  supabase: ServerSupabaseClient,
  organizationId: string,
  payload: CondominiumPayload,
): Promise<string> {
  const { data, error } = await supabase
    .from("condominiums")
    .insert({
      organization_id: organizationId,
      name: payload.name,
      address: payload.address,
    })
    .select("id")
    .single();

  if (error) {
    throw mapCondominiumError(error, "condominium.create_failed");
  }

  const row = data as unknown as { id?: string } | null;

  if (!row?.id) {
    logger.error("condominium.create_missing_id", {});
    throw new AppError("SERVICE_UNAVAILABLE", {
      internalMessage: "condominium.create_missing_id",
    });
  }

  return row.id;
}

/**
 * Atualiza nome/endereço de um condomínio escopado à organização.
 * Retorna false quando nenhuma linha foi atualizada (inexistente ou outra
 * organização — sem revelar existência). Auditoria via trigger do banco.
 */
export async function updateCondominium(
  supabase: ServerSupabaseClient,
  organizationId: string,
  id: string,
  payload: CondominiumPayload,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("condominiums")
    .update({
      name: payload.name,
      address: payload.address,
    })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapCondominiumError(error, "condominium.update_failed");
  }

  return Boolean(data);
}

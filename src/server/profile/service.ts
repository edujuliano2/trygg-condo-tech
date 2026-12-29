import "server-only";

import { AppError, mapDatabaseError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Carrega o próprio perfil (public.users) via cliente user-scoped (RLS).
 * Retorna null quando o registro não existe; erros de consulta viram
 * AppError(SERVICE_UNAVAILABLE) sem expor detalhes ao usuário.
 */
export async function getProfileForUser(
  supabase: ServerSupabaseClient,
  userId: string,
): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("users")
    .select("id, full_name, email")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    logger.error("profile.load_failed", {
      userId,
      errorCode: error.code,
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  if (!data) {
    return null;
  }

  const row = data as unknown as Partial<ProfileRow>;

  if (
    typeof row.id !== "string" ||
    typeof row.full_name !== "string" ||
    typeof row.email !== "string"
  ) {
    logger.error("profile.invalid_row", { userId });
    return null;
  }

  return { id: row.id, full_name: row.full_name, email: row.email };
}

/**
 * Atualiza apenas o nome do próprio perfil (RLS + grant de coluna
 * `UPDATE (full_name)`). Retorna false se nenhuma linha foi atualizada.
 */
export async function updateProfileName(
  supabase: ServerSupabaseClient,
  userId: string,
  fullName: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("users")
    .update({ full_name: fullName })
    .eq("id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    logger.error("profile.update_name_failed", {
      userId,
      errorCode: error.code,
      ...describeError(error),
    });
    throw mapDatabaseError(error);
  }

  return Boolean(data);
}

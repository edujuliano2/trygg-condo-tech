import { z } from "zod";

/**
 * Esquemas de validação de condomínios (compartilhados cliente/servidor).
 * D-05: nome obrigatório e único por organização (case-insensitive);
 * endereço opcional (texto livre, até 500 caracteres).
 */

export const CONDOMINIUM_DUPLICATE_NAME_MESSAGE =
  "Já existe um condomínio com este nome nesta organização.";

export const condominiumNameSchema = z
  .string()
  .trim()
  .min(1, { message: "Informe o nome do condomínio." })
  .max(150, { message: "O nome deve ter no máximo 150 caracteres." });

export const condominiumAddressSchema = z
  .string()
  .trim()
  .max(500, { message: "O endereço deve ter no máximo 500 caracteres." });

export const condominiumIdSchema = z
  .string()
  .trim()
  .min(1, { message: "Condomínio inválido." })
  .pipe(z.uuid({ error: "Condomínio inválido." }));

export const condominiumSchema = z.object({
  name: condominiumNameSchema,
  address: condominiumAddressSchema,
});

export const updateCondominiumSchema = condominiumSchema.extend({
  id: condominiumIdSchema,
});

export type CondominiumInput = z.infer<typeof condominiumSchema>;
export type UpdateCondominiumInput = z.infer<typeof updateCondominiumSchema>;

/**
 * Converte endereço vazio/whitespace em NULL (D-05 / plano §7.3).
 */
export function normalizeCondominiumAddress(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

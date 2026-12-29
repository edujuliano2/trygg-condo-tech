import type { ZodError } from "zod";

export type FieldErrors = Record<string, string[]>;

/**
 * Converte erros do Zod em um mapa simples campo -> mensagens.
 */
export function fieldErrorsFromZod(error: ZodError): FieldErrors {
  const result: FieldErrors = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "_form";
    const messages = result[key] ?? [];
    messages.push(issue.message);
    result[key] = messages;
  }

  return result;
}

/**
 * Lê um valor string de FormData (ignora File/ausente).
 */
export function getFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

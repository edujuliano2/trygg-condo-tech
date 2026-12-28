import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combina classes Tailwind condicionalmente, resolvendo conflitos.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const FALLBACK_REDIRECT = "/painel";

/**
 * Sanitiza o parâmetro `next` de redirecionamentos.
 *
 * Aceita apenas caminhos relativos iniciados por uma única `/`.
 * Rejeita URLs absolutas, protocol-relative (`//host`), barras invertidas,
 * caracteres de controle e valores que não sejam strings de caminho.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = FALLBACK_REDIRECT) {
  if (typeof value !== "string") {
    return fallback;
  }

  const candidate = value.trim();

  if (candidate.length === 0 || candidate.length > 2048) {
    return fallback;
  }

  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }

  if (candidate.includes("\\")) {
    return fallback;
  }

  if (/[\u0000-\u001f\u007f]/.test(candidate)) {
    return fallback;
  }

  return candidate;
}

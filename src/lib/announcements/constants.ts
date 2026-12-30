/**
 * Constantes do Incremento 4 — Gerador de Comunicados (D-25 a D-41).
 */

export const ANNOUNCEMENT_MAX_SOLICITATION_CHARS = 2000;
export const ANNOUNCEMENT_TITLE_MIN_CHARS = 1;
export const ANNOUNCEMENT_TITLE_MAX_CHARS = 150;
export const ANNOUNCEMENT_SUBJECT_MIN_CHARS = 1;
export const ANNOUNCEMENT_SUBJECT_MAX_CHARS = 100;
export const ANNOUNCEMENT_BODY_MIN_CHARS = 1;
export const ANNOUNCEMENT_BODY_MAX_CHARS = 10000;
export const ANNOUNCEMENT_PAGE_SIZE = 20;
export const ANNOUNCEMENT_MAX_GAPS = 20;
export const ANNOUNCEMENT_MAX_GAP_CHARS = 200;
export const ANNOUNCEMENT_MAX_SOURCES = 50;

export const ANNOUNCEMENT_SUBJECT_OPTIONS = [
  "Avisos de manutenção",
  "Comunicados sobre obras",
  "Informações sobre interrupção de serviços",
  "Avisos sobre regras de convivência",
  "Comunicados sobre eventos",
  "Orientações aos moradores",
] as const;

export const ANNOUNCEMENT_SUBJECT_OTHER_LABEL = "Outro";

export const ANNOUNCEMENT_STATUS_LABELS = {
  draft: "Rascunho",
  approved: "Aprovado",
} as const;

export const ANNOUNCEMENT_ORIGIN_LABELS = {
  ai_generation: "Gerado por IA",
  manual_edit: "Edição manual",
} as const;

export const ANNOUNCEMENT_SENSITIVE_TOPIC_LABELS: Record<string, string> = {
  juridico: "jurídico",
  financeiro: "financeiro",
  multas: "multas",
  conflitos: "conflitos",
};

export const ANNOUNCEMENT_SUBJECT_PLACEHOLDER = "Selecione o assunto";
export const ANNOUNCEMENT_OTHER_SUBJECT_PLACEHOLDER = "Descreva o assunto (máx. 100 caracteres)";

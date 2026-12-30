/**
 * Constantes do Incremento 5 — Gerador de Atas (D-42 a D-47, D-59 a D-61).
 */

export const MINUTE_MEETING_TYPE_VALUES = [
  "ago",
  "age",
  "conselho",
  "administrativa",
  "outro",
] as const;

export type MinuteMeetingType = (typeof MINUTE_MEETING_TYPE_VALUES)[number];

export const MINUTE_MEETING_TYPE_LABELS: Record<MinuteMeetingType, string> = {
  ago: "AGO",
  age: "AGE",
  conselho: "Reunião de Conselho",
  administrativa: "Reunião Administrativa",
  outro: "Outro",
};

export function getMinuteMeetingTypeLabel(
  type: MinuteMeetingType | string | null | undefined,
  other?: string | null,
): string {
  if (type === "outro" && other && other.trim().length > 0) {
    return other.trim();
  }

  if (type && type in MINUTE_MEETING_TYPE_LABELS) {
    return MINUTE_MEETING_TYPE_LABELS[type as MinuteMeetingType];
  }

  return "Outro";
}

export const MINUTE_MEETING_TYPE_OTHER_MAX_CHARS = 80;
export const MINUTE_TITLE_MIN_CHARS = 1;
export const MINUTE_TITLE_MAX_CHARS = 150;
export const MINUTE_BODY_MIN_CHARS = 1;
export const MINUTE_BODY_MAX_CHARS = 20000;
export const MINUTE_LOCATION_MAX_CHARS = 200;
export const MINUTE_DELIBERATIONS_MAX_CHARS = 8000;
export const MINUTE_NOTES_MAX_CHARS = 8000;
export const MINUTE_MAX_PARTICIPANTS = 100;
export const MINUTE_PARTICIPANT_NAME_MAX_CHARS = 120;
export const MINUTE_PARTICIPANT_ROLE_MAX_CHARS = 80;
export const MINUTE_MAX_AGENDA_ITEMS = 50;
export const MINUTE_AGENDA_ITEM_MAX_CHARS = 200;
export const MINUTE_PAGE_SIZE = 20;
export const MINUTE_MAX_GAPS = 20;
export const MINUTE_MAX_GAP_CHARS = 200;

export const MINUTE_STATUS_LABELS = {
  draft: "Rascunho",
  approved: "Aprovada",
} as const;

export const MINUTE_ORIGIN_LABELS = {
  ai_generation: "Gerada por IA",
  manual_edit: "Edição manual",
} as const;

export const MINUTE_SENSITIVE_TOPIC_LABELS: Record<string, string> = {
  juridico: "jurídico",
  financeiro: "financeiro",
  multas: "multas",
  conflitos: "conflitos",
};

export const MINUTE_SECTION_KEYS = [
  "header",
  "participants",
  "agenda",
  "deliberations",
  "decisions",
  "closing",
] as const;

export const MINUTE_SECTION_LABELS: Record<(typeof MINUTE_SECTION_KEYS)[number], string> = {
  header: "Cabeçalho",
  participants: "Participantes",
  agenda: "Pautas",
  deliberations: "Deliberações",
  decisions: "Decisões identificadas",
  closing: "Encerramento",
};

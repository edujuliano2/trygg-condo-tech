/**
 * Identidade da plataforma (ADR-015 / Design System — Etapa B).
 * Centraliza nome, short name, descrição e o atributo reservado para a
 * preparação de white-label (Fase 7). Nenhuma configuração por organização
 * é implementada nesta fase.
 */
export const BRAND = {
  productName: "Síndico Assistente IA",
  shortName: "Síndico IA",
  companyName: "Trygg Condo Tech",
  tagline: "Gestão documental inteligente e assistente de IA para síndicos profissionais.",
  description:
    "Plataforma para síndicos profissionais administrarem múltiplos condomínios com segurança, organização e inteligência artificial.",
} as const;

/**
 * Atributo reservado para sobrescrever tokens de marca por organização no
 * futuro (ex.: `[data-org-theme="org-id"] { --primary: ...; }` — Fase 7).
 */
export const ORG_THEME_ATTRIBUTE = "data-org-theme";

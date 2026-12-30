import { ANNOUNCEMENT_SENSITIVE_TOPIC_LABELS } from "@/lib/announcements/constants";
import type { AnnouncementFlags } from "@/server/announcements/types";

/**
 * Classificação determinística de tema sensível (D-37; V4-06/13).
 * Não bloqueia geração/aprovação; apenas orienta aviso na UI e cautela no prompt.
 */

const SENSITIVE_TOPIC_PATTERNS: Array<{
  topic: keyof typeof ANNOUNCEMENT_SENSITIVE_TOPIC_LABELS;
  pattern: RegExp;
}> = [
  {
    topic: "juridico",
    pattern:
      /\b(jur[ií]dic[oa]s?|advogad[oa]s?|process[oa]s?|a[cç][aã]o judicial|liminar|judicial|tribunal|contrato|cl[aá]usula|responsabilidade civil|indeniza[cç][aã]o)\b/i,
  },
  {
    topic: "financeiro",
    pattern:
      /\b(financeir[oa]s?|cobran[cç]a|or[cç]amento|taxa extra|fundo de reserva|reajuste|aumento de taxa|boleto|inadimpl[eê]ncia|balancete|presta[cç][aã]o de contas)\b/i,
  },
  {
    topic: "multas",
    pattern: /\b(mult[ao]s?|penalidade|infra[cç][aã]o|advert[eê]ncia)\b/i,
  },
  {
    topic: "conflitos",
    pattern:
      /\b(conflito|desentendimento|reclama[cç][aã]o|briga|vizinh[oa]s?|ass[eé]dio|barulho|perturba[cç][aã]o|den[uú]ncia)\b/i,
  },
];

export function classifySensitiveTopics(...texts: Array<string | null | undefined>): string[] {
  const corpus = texts.filter(Boolean).join("\n");
  const topics: string[] = [];

  for (const { topic, pattern } of SENSITIVE_TOPIC_PATTERNS) {
    if (pattern.test(corpus)) {
      topics.push(topic);
    }
  }

  return topics;
}

export function buildAnnouncementFlags(
  ...texts: Array<string | null | undefined>
): AnnouncementFlags {
  const sensitiveTopics = classifySensitiveTopics(...texts);
  return sensitiveTopics.length > 0 ? { sensitive_topics: sensitiveTopics } : {};
}

export function getSensitiveTopicLabels(flags: AnnouncementFlags | null | undefined): string[] {
  const topics = Array.isArray(flags?.sensitive_topics) ? flags.sensitive_topics : [];

  return topics
    .map((topic) => {
      if (typeof topic !== "string") {
        return "";
      }

      return (
        ANNOUNCEMENT_SENSITIVE_TOPIC_LABELS[
          topic as keyof typeof ANNOUNCEMENT_SENSITIVE_TOPIC_LABELS
        ] ?? topic
      );
    })
    .filter(Boolean);
}

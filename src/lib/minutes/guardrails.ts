import { classifySensitiveTopics } from "@/lib/announcements/guardrails";
import { MINUTE_SENSITIVE_TOPIC_LABELS } from "@/lib/minutes/constants";
import type { MinuteFlags } from "@/server/minutes/types";

/**
 * Classificação determinística de tema sensível em atas (D-60 / V5-09).
 * Reutiliza os grupos de comunicados (jurídico/financeiro/multas/conflitos),
 * sem bloquear geração/aprovação e sem gravar conteúdo em logs/auditoria.
 */

export function buildMinuteFlags(...texts: Array<string | null | undefined>): MinuteFlags {
  const sensitiveTopics = classifySensitiveTopics(...texts);
  return sensitiveTopics.length > 0 ? { sensitive_topics: sensitiveTopics } : {};
}

export function getMinuteSensitiveTopicLabels(flags: MinuteFlags | null | undefined): string[] {
  const topics = Array.isArray(flags?.sensitive_topics) ? flags.sensitive_topics : [];

  return topics
    .map((topic) => {
      if (typeof topic !== "string") {
        return "";
      }

      return (
        MINUTE_SENSITIVE_TOPIC_LABELS[topic as keyof typeof MINUTE_SENSITIVE_TOPIC_LABELS] ?? topic
      );
    })
    .filter(Boolean);
}

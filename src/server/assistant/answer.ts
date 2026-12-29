import type { AssistantCitation, RetrievedChunk } from "@/server/assistant/types";

export const ABSTENTION_MESSAGE =
  "Não encontrei informações suficientes nos documentos indexados deste condomínio para responder a essa pergunta.";

export const ABSTENTION_REASON_INSUFFICIENT_EVIDENCE = "insufficient_evidence";

function normalizeExcerpt(content: string, maxLength = 300): string {
  const normalized = content.replace(/\s+/g, " ").trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Mapeia os marcadores [n] da resposta do modelo apenas para os trechos
 * efetivamente enviados (1..N). Marcadores inválidos são removidos e as
 * citações são formadas no servidor (snapshot sem URL; RF-12/D-18).
 */
export function mapAnswerCitations(
  rawAnswer: string,
  chunks: readonly RetrievedChunk[],
): { content: string; citations: AssistantCitation[] } {
  const byIndex = new Map<number, RetrievedChunk>();

  chunks.forEach((chunk, position) => {
    byIndex.set(position + 1, chunk);
  });

  const usedIndexes = new Set<number>();

  const cleaned = rawAnswer
    .replace(/\[(\d{1,2})\]/g, (match, digits: string) => {
      const index = Number.parseInt(digits, 10);

      if (byIndex.has(index)) {
        usedIndexes.add(index);
        return `[${index}]`;
      }

      return "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();

  const content = cleaned.length > 0 ? cleaned : rawAnswer.trim();

  const citations: AssistantCitation[] = [...usedIndexes]
    .sort((left, right) => left - right)
    .map((index) => {
      const chunk = byIndex.get(index);

      return {
        index,
        document_id: chunk?.documentId ?? "",
        document_title: chunk?.documentTitle ?? "",
        page_number: chunk?.pageNumber ?? null,
        chunk_index: chunk?.chunkIndex ?? 0,
        excerpt: normalizeExcerpt(chunk?.content ?? ""),
      };
    })
    .filter((citation) => citation.document_id.length > 0);

  return { content, citations };
}

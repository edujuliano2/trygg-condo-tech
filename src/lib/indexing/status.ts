/**
 * Estados e utilitários de indexação documental (D-16/D-17 / RF-02).
 * Módulo puro (client/server).
 */

export const INDEXING_STATUSES = [
  "not_indexed",
  "pending",
  "indexing",
  "indexed",
  "failed",
] as const;

export type IndexingStatus = (typeof INDEXING_STATUSES)[number];

export const INDEXABLE_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
] as const;

export function isIndexableMimeType(mimeType: string | null | undefined): boolean {
  return (
    typeof mimeType === "string" && (INDEXABLE_MIME_TYPES as readonly string[]).includes(mimeType)
  );
}

export const INDEXING_STATUS_LABELS: Record<IndexingStatus, string> = {
  not_indexed: "Não indexado",
  pending: "Pendente",
  indexing: "Indexando…",
  indexed: "Indexado",
  failed: "Falha na indexação",
};

export function normalizeIndexingStatus(value: unknown): IndexingStatus {
  return typeof value === "string" && (INDEXING_STATUSES as readonly string[]).includes(value)
    ? (value as IndexingStatus)
    : "not_indexed";
}

export function canRetryIndexing(status: IndexingStatus): boolean {
  return status === "failed" || status === "pending";
}

export function isIndexingInProgress(status: IndexingStatus): boolean {
  return status === "pending" || status === "indexing";
}

export const INDEXING_STALE_AFTER_MS = 10 * 60 * 1000;

export function isIndexingStale(
  status: IndexingStatus,
  startedAt: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (status !== "indexing") {
    return false;
  }

  if (!startedAt) {
    return true;
  }

  const parsed = Date.parse(startedAt);
  return Number.isNaN(parsed) || nowMs - parsed > INDEXING_STALE_AFTER_MS;
}

const INDEXING_ERROR_MESSAGES: Record<string, string> = {
  no_extractable_text:
    "Não foi possível extrair texto do arquivo (por exemplo, PDF sem texto selecionável).",
  extraction_failed: "Não foi possível ler o conteúdo do arquivo.",
  download_failed: "Não foi possível acessar o arquivo armazenado.",
  provider_unavailable: "O serviço de IA está temporariamente indisponível.",
  provider_not_configured: "O serviço de IA não está configurado neste ambiente.",
  embedding_failed: "Não foi possível gerar os vetores de busca do documento.",
  invalid_content: "O conteúdo do arquivo não pôde ser processado.",
  unknown: "Não foi possível concluir a indexação. Tente novamente.",
};

export function getIndexingErrorMessage(code: string | null | undefined): string {
  if (!code) {
    return INDEXING_ERROR_MESSAGES.unknown ?? "Não foi possível concluir a indexação.";
  }

  return INDEXING_ERROR_MESSAGES[code] ?? INDEXING_ERROR_MESSAGES.unknown ?? code;
}

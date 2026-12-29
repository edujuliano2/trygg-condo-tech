import { DocumentDownloadButton } from "@/components/documents/document-download-button";
import type { AssistantCitation } from "@/server/assistant/types";

interface CitationListProps {
  condominiumId: string;
  citations: AssistantCitation[];
}

export function CitationList({ condominiumId, citations }: CitationListProps) {
  if (citations.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Fontes</p>
      <ol className="flex flex-col gap-2">
        {citations.map((citation) => (
          <li
            key={`${citation.index}-${citation.document_id}-${citation.chunk_index}`}
            className="rounded-lg border bg-background p-3 text-sm text-card-foreground"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium break-words">
                  [{citation.index}] {citation.document_title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {citation.page_number !== null
                    ? `Página ${citation.page_number}`
                    : "Trecho do documento"}
                </p>
              </div>
              <DocumentDownloadButton
                condominiumId={condominiumId}
                documentId={citation.document_id}
                label="Abrir documento"
                size="sm"
                variant="outline"
              />
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer rounded-sm text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                Ver trecho
              </summary>
              <p className="mt-1 text-sm break-words whitespace-pre-line">{citation.excerpt}</p>
            </details>
          </li>
        ))}
      </ol>
    </div>
  );
}

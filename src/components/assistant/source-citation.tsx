import { DocumentReference } from "@/components/assistant/document-reference";
import { DocumentDownloadButton } from "@/components/documents/document-download-button";
import type { AssistantCitation } from "@/server/assistant/types";

interface SourceCitationProps {
  condominiumId: string;
  citation: AssistantCitation;
}

/**
 * Fonte citada pelo assistente: documento, página/trecho e ação para abrir o
 * arquivo com segurança (URL assinada emitida no servidor).
 */
export function SourceCitation({ condominiumId, citation }: SourceCitationProps) {
  return (
    <li
      className="rounded-md border border-border bg-background p-3 text-sm text-card-foreground"
      data-slot="source-citation"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <DocumentReference citation={citation} />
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
  );
}

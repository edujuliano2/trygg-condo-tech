import type { AssistantCitation } from "@/server/assistant/types";

interface DocumentReferenceProps {
  citation: AssistantCitation;
}

/**
 * Referência de documento citado em uma resposta do assistente.
 */
export function DocumentReference({ citation }: DocumentReferenceProps) {
  return (
    <div className="min-w-0" data-slot="document-reference">
      <p className="font-medium break-words">
        [{citation.index}] {citation.document_title}
      </p>
      <p className="text-xs text-muted-foreground">
        {citation.page_number !== null ? `Página ${citation.page_number}` : "Trecho do documento"}
      </p>
    </div>
  );
}

import Link from "next/link";
import { FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AnnouncementSource } from "@/server/announcements/types";

interface AnnouncementSourcesProps {
  condominiumId: string;
  sources: readonly AnnouncementSource[];
}

export function AnnouncementSources({ condominiumId, sources }: AnnouncementSourcesProps) {
  if (sources.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2" data-slot="announcement-sources">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Fontes consultadas
      </p>
      <ol className="flex flex-col gap-2">
        {sources.map((source) => (
          <li
            key={`${source.index}-${source.document_id}-${source.chunk_index}`}
            className="rounded-md border border-border bg-background p-3 text-sm text-card-foreground"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-start gap-2 font-medium break-words">
                  <FileText
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>
                    [{source.index}] {source.document_title}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {source.page_number !== null
                    ? `Página ${source.page_number}`
                    : "Trecho do documento"}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/condominios/${condominiumId}/documentos/${source.document_id}`}
                  aria-label={`Abrir documento ${source.document_title}`}
                >
                  Abrir documento
                </Link>
              </Button>
            </div>
            {source.excerpt ? (
              <details className="mt-2">
                <summary className="cursor-pointer rounded-sm text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                  Ver trecho
                </summary>
                <p className="mt-1 text-sm break-words whitespace-pre-line">{source.excerpt}</p>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

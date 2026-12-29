import Link from "next/link";

import { DocumentIndexingAutoRefresh } from "@/components/documents/document-indexing-auto-refresh";
import { DocumentRetryIndexingButton } from "@/components/documents/document-retry-indexing-button";
import { IndexingStatusBadge } from "@/components/documents/indexing-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getIndexingErrorMessage,
  isIndexableMimeType,
  isIndexingInProgress,
  isIndexingStale,
  normalizeIndexingStatus,
} from "@/lib/indexing/status";

interface DocumentIndexingPanelProps {
  condominiumId: string;
  documentId: string;
  mimeType: string;
  indexingStatus: string | null | undefined;
  indexingError: string | null | undefined;
  indexingStartedAt?: string | null;
  indexedAt?: string | null;
}

function formatDateTime(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function DocumentIndexingPanel({
  condominiumId,
  documentId,
  mimeType,
  indexingStatus,
  indexingError,
  indexingStartedAt,
  indexedAt,
}: DocumentIndexingPanelProps) {
  const status = normalizeIndexingStatus(indexingStatus);
  const indexable = isIndexableMimeType(mimeType);
  const stale = isIndexingStale(status, indexingStartedAt);
  const inProgress = isIndexingInProgress(status) && !stale;
  const showRetry =
    indexable &&
    (status === "failed" ||
      status === "pending" ||
      status === "not_indexed" ||
      (status === "indexing" && stale));
  const indexedAtLabel = formatDateTime(indexedAt);

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Indexação</CardTitle>
          <IndexingStatusBadge status={status} />
        </div>
        <CardDescription>
          Documentos em PDF, DOCX e TXT podem ser indexados para consulta pelo assistente de IA.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {!indexable ? (
          <p className="text-muted-foreground">
            Este formato não é indexado pelo assistente; o arquivo continua disponível para consulta
            e download.
          </p>
        ) : null}

        {indexable && status === "indexed" ? (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground">
              Conteúdo indexado e disponível para perguntas no Assistente deste condomínio.
              {indexedAtLabel ? ` Concluído em ${indexedAtLabel}.` : ""}
            </p>
            <div>
              <Button asChild size="sm">
                <Link href={`/condominios/${condominiumId}/assistente`}>Ir para o Assistente</Link>
              </Button>
            </div>
          </div>
        ) : null}

        {indexable && status === "pending" ? (
          <p className="text-muted-foreground">
            Documento enviado — indexação automática em andamento. Você poderá fazer perguntas no
            Assistente assim que a indexação terminar.
          </p>
        ) : null}

        {indexable && status === "indexing" ? (
          <p className="text-muted-foreground">
            {stale
              ? "A indexação parece não ter sido concluída. Você pode tentar novamente."
              : "Indexação automática em andamento. Você poderá fazer perguntas no Assistente assim que a indexação terminar."}
          </p>
        ) : null}

        {indexable && status === "failed" ? (
          <p className="text-destructive-strong" role="alert">
            {getIndexingErrorMessage(indexingError)}
          </p>
        ) : null}

        {indexable && status === "not_indexed" ? (
          <p className="text-muted-foreground">
            Documento ainda não indexado. Use a ação abaixo para solicitar a indexação.
          </p>
        ) : null}

        <DocumentIndexingAutoRefresh
          active={inProgress}
          message="Indexação automática em andamento. Atualizando o status automaticamente…"
        />

        {showRetry ? (
          <DocumentRetryIndexingButton
            condominiumId={condominiumId}
            documentId={documentId}
            label={status === "failed" ? "Tentar novamente" : "Indexar documento"}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

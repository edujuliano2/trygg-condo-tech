import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DocumentDeleteButton } from "@/components/documents/document-delete-button";
import { DocumentDownloadButton } from "@/components/documents/document-download-button";
import { DocumentIndexingPanel } from "@/components/documents/document-indexing-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFileSize, getDocumentTypeLabel } from "@/lib/documents/file-types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getDocumentForCondominium } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Detalhes do documento",
};

export const dynamic = "force-dynamic";

interface DocumentDetailsPageProps {
  params: Promise<{ id: string; documentId: string }>;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default async function DocumentDetailsPage({ params }: DocumentDetailsPageProps) {
  const { id: rawCondominiumId, documentId: rawDocumentId } = await params;
  const context = await getAuthContext(
    `/condominios/${rawCondominiumId}/documentos/${rawDocumentId}`,
  );

  const condominiumIdResult = documentUuidSchema.safeParse(rawCondominiumId);
  const documentIdResult = documentUuidSchema.safeParse(rawDocumentId);

  if (!condominiumIdResult.success || !documentIdResult.success) {
    notFound();
  }

  const condominiumId = condominiumIdResult.data;
  const documentId = documentIdResult.data;
  const supabase = await createSupabaseServerClient();
  const result = await getDocumentForCondominium(
    supabase,
    context.organization.id,
    condominiumId,
    documentId,
  );

  if (!result) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "document",
      resourceId: documentId,
      metadata: {
        operation: "view_document",
        attempted_resource_type: "document",
        attempted_resource_id: documentId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { document, condominium } = result;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/condominios/${condominiumId}/documentos`}
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para documentos
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{document.title}</h1>
        <p className="text-sm text-muted-foreground">
          Documento de <span className="font-medium text-foreground">{condominium.name}</span>.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Informações do documento</CardTitle>
          <CardDescription>Dados cadastrais e metadados do arquivo.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Arquivo
              </dt>
              <dd className="text-sm font-medium break-words">{document.original_filename}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Tipo
              </dt>
              <dd className="text-sm">{getDocumentTypeLabel(document.mime_type)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Tamanho
              </dt>
              <dd className="text-sm">{formatFileSize(document.size_bytes)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Autor
              </dt>
              <dd className="text-sm">{document.uploaded_by_name}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Enviado em
              </dt>
              <dd className="text-sm">{formatDateTime(document.created_at)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Última atualização
              </dt>
              <dd className="text-sm">{formatDateTime(document.updated_at)}</dd>
            </div>
            {document.description ? (
              <div className="flex flex-col gap-1 sm:col-span-2">
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Descrição
                </dt>
                <dd className="text-sm break-words whitespace-pre-line">{document.description}</dd>
              </div>
            ) : null}
          </dl>
        </CardContent>
      </Card>

      <DocumentIndexingPanel
        condominiumId={condominiumId}
        documentId={documentId}
        mimeType={document.mime_type}
        indexingStatus={document.indexing_status}
        indexingError={document.indexing_error}
        indexingStartedAt={document.indexing_started_at}
        indexedAt={document.indexed_at}
      />

      <div className="flex max-w-2xl flex-col gap-3">
        <div className="flex flex-wrap items-start gap-3">
          <DocumentDownloadButton condominiumId={condominiumId} documentId={documentId} />
          <Button asChild variant="outline">
            <Link href={`/condominios/${condominiumId}/documentos/${documentId}/substituir`}>
              Substituir documento
            </Link>
          </Button>
        </div>
        <DocumentDeleteButton
          condominiumId={condominiumId}
          documentId={documentId}
          documentTitle={document.title}
        />
      </div>
    </main>
  );
}

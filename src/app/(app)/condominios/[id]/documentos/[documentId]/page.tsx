import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Replace } from "lucide-react";

import { DocumentDeleteButton } from "@/components/documents/document-delete-button";
import { DocumentDownloadButton } from "@/components/documents/document-download-button";
import { DocumentIndexingPanel } from "@/components/documents/document-indexing-panel";
import { DataList } from "@/components/shared/list-row";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { formatFileSize, getDocumentTypeLabel } from "@/lib/documents/file-types";
import { formatDateTimePtBr } from "@/lib/format";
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

  const details = [
    { label: "Arquivo", value: <span className="break-words">{document.original_filename}</span> },
    { label: "Tipo", value: getDocumentTypeLabel(document.mime_type) },
    { label: "Tamanho", value: formatFileSize(document.size_bytes) },
    { label: "Autor", value: document.uploaded_by_name },
    { label: "Enviado em", value: formatDateTimePtBr(document.created_at) },
    { label: "Última atualização", value: formatDateTimePtBr(document.updated_at) },
    ...(document.description
      ? [
          {
            label: "Descrição",
            value: <span className="break-words whitespace-pre-line">{document.description}</span>,
          },
        ]
      : []),
  ];

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/condominios/${condominiumId}/documentos`}
          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Voltar para documentos
        </Link>
        <PageHeader
          title={document.title}
          description={
            <>
              Documento de <span className="font-medium text-foreground">{condominium.name}</span>.
            </>
          }
          actions={
            <>
              <DocumentDownloadButton
                condominiumId={condominiumId}
                documentId={documentId}
                label="Baixar documento"
              />
              <Button asChild variant="outline">
                <Link href={`/condominios/${condominiumId}/documentos/${documentId}/substituir`}>
                  <Replace className="size-4" aria-hidden="true" />
                  Substituir documento
                </Link>
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        <div className="flex flex-col gap-6">
          <SectionCard
            title="Informações do documento"
            description="Dados cadastrais e metadados do arquivo."
          >
            <DataList items={details} />
          </SectionCard>

          <DocumentIndexingPanel
            condominiumId={condominiumId}
            documentId={documentId}
            mimeType={document.mime_type}
            indexingStatus={document.indexing_status}
            indexingError={document.indexing_error}
            indexingStartedAt={document.indexing_started_at}
            indexedAt={document.indexed_at}
          />
        </div>

        <SectionCard
          title="Zona de risco"
          description="A exclusão remove o registro e o arquivo armazenado. Esta ação não pode ser desfeita."
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Se precisar apenas trocar o arquivo, use “Substituir documento” para manter o
              histórico de cadastro.
            </p>
            <DocumentDeleteButton
              condominiumId={condominiumId}
              documentId={documentId}
              documentTitle={document.title}
            />
          </div>
        </SectionCard>
      </div>
    </main>
  );
}

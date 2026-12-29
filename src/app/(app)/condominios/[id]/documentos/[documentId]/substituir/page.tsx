import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DocumentReplaceForm } from "@/components/documents/document-replace-form";
import { PageHeader } from "@/components/shared/page-header";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getDocumentForCondominium } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Substituir documento",
};

export const dynamic = "force-dynamic";

interface ReplaceDocumentPageProps {
  params: Promise<{ id: string; documentId: string }>;
}

export default async function ReplaceDocumentPage({ params }: ReplaceDocumentPageProps) {
  const { id: rawCondominiumId, documentId: rawDocumentId } = await params;
  const context = await getAuthContext(
    `/condominios/${rawCondominiumId}/documentos/${rawDocumentId}/substituir`,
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
        operation: "replace_document_page",
        attempted_resource_type: "document",
        attempted_resource_id: documentId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { document } = result;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/condominios/${condominiumId}/documentos/${documentId}`}
          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Voltar para o documento
        </Link>
        <PageHeader
          title="Substituir documento"
          description={<span className="break-words">{document.title}</span>}
        />
      </div>

      <div className="max-w-2xl">
        <DocumentReplaceForm
          condominiumId={condominiumId}
          documentId={documentId}
          currentFilename={document.original_filename}
          currentMimeType={document.mime_type}
          currentSizeBytes={document.size_bytes}
        />
      </div>
    </main>
  );
}

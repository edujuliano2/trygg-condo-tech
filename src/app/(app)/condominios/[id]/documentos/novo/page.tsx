import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DocumentUploadForm } from "@/components/documents/document-upload-form";
import { PageHeader } from "@/components/shared/page-header";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Enviar documento",
};

export const dynamic = "force-dynamic";

interface NewDocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function NewDocumentPage({ params }: NewDocumentPageProps) {
  const { id: rawId } = await params;
  const context = await getAuthContext(`/condominios/${rawId}/documentos/novo`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const supabase = await createSupabaseServerClient();
  const condominium = await getCondominiumForOrganization(
    supabase,
    context.organization.id,
    condominiumId,
  );

  if (!condominium) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        operation: "upload_document_page",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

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
          title="Enviar documento"
          description={
            <>
              Envie um documento para{" "}
              <span className="font-medium text-foreground">{condominium.name}</span>.
            </>
          }
        />
      </div>

      <div className="max-w-2xl">
        <DocumentUploadForm condominiumId={condominiumId} condominiumName={condominium.name} />
      </div>
    </main>
  );
}

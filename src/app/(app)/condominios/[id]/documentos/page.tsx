import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilePlus2 } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { DocumentIndexingAutoRefresh } from "@/components/documents/document-indexing-auto-refresh";
import { DocumentList } from "@/components/documents/document-list";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { DOCUMENT_PAGE_SIZE } from "@/lib/documents/file-types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getAuthContext } from "@/server/auth/get-auth-context";
import {
  getCondominiumForOrganization,
  listDocumentsForCondominium,
  type DocumentListItem,
} from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Documentos do condomínio",
};

export const dynamic = "force-dynamic";

interface DocumentsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function DocumentsPage({ params, searchParams }: DocumentsPageProps) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawId}/documentos`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const rawPage = typeof query.page === "string" ? Number.parseInt(query.page, 10) : 1;
  const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  let condominium: { id: string; name: string } | null = null;
  let documents: DocumentListItem[] = [];
  let total = 0;
  let page = requestedPage;
  let pageSize = DOCUMENT_PAGE_SIZE;
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominium = await getCondominiumForOrganization(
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
          operation: "view_documents",
          attempted_resource_type: "condominium",
          attempted_resource_id: condominiumId,
          reason: "not_found_or_forbidden",
        },
      });
      notFound();
    }

    const result = await listDocumentsForCondominium(supabase, condominiumId, {
      page: requestedPage,
      pageSize: DOCUMENT_PAGE_SIZE,
    });
    documents = result.items;
    total = result.total;
    page = result.page;
    pageSize = result.pageSize;
  } catch {
    loadFailed = true;
  }

  if (loadFailed || !condominium) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar os documentos"
          description="Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}/documentos`}
          action={
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}`}>Voltar para o condomínio</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="documents"
        actions={
          <Button asChild>
            <Link href={`/condominios/${condominiumId}/documentos/novo`}>
              <FilePlus2 className="size-4" aria-hidden="true" />
              Enviar documento
            </Link>
          </Button>
        }
      />

      {documents.some(
        (document) =>
          document.indexing_status === "pending" || document.indexing_status === "indexing",
      ) ? (
        <DocumentIndexingAutoRefresh
          active
          message="Indexação automática em andamento — o status será atualizado automaticamente."
        />
      ) : null}

      {documents.length === 0 ? (
        <EmptyState
          icon={<FilePlus2 />}
          title="Nenhum documento cadastrado"
          description="Envie o primeiro documento deste condomínio para começar a organizar os arquivos. Formatos aceitos: PDF, DOCX, XLSX, PPTX, TXT, PNG e JPG/JPEG, até 20 MB por arquivo."
          action={
            <Button asChild>
              <Link href={`/condominios/${condominiumId}/documentos/novo`}>
                Enviar primeiro documento
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <DocumentList condominiumId={condominiumId} documents={documents} />

          {totalPages > 1 ? (
            <nav
              aria-label="Paginação dos documentos"
              className="flex items-center justify-between gap-3 text-sm"
            >
              {hasPrevious ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/condominios/${condominiumId}/documentos?page=${page - 1}`}>
                    Página anterior
                  </Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Página {page} de {totalPages}
              </span>
              {hasNext ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/condominios/${condominiumId}/documentos?page=${page + 1}`}>
                    Próxima página
                  </Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}
    </main>
  );
}

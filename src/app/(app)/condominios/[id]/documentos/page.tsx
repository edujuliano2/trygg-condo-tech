import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { DocumentIndexingAutoRefresh } from "@/components/documents/document-indexing-auto-refresh";
import { IndexingStatusBadge } from "@/components/documents/indexing-status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DOCUMENT_PAGE_SIZE,
  formatFileSize,
  getDocumentTypeLabel,
} from "@/lib/documents/file-types";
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

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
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
        <div className="flex flex-col gap-1">
          <Link
            href={`/condominios/${condominiumId}`}
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            ← Voltar para o condomínio
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Documentos</h1>
        </div>
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Não foi possível carregar os documentos</CardTitle>
            <CardDescription>
              Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Tente novamente em instantes.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href={`/condominios/${condominiumId}/documentos`}>Tentar novamente</Link>
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/condominios/${condominiumId}`}
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para o condomínio
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Documentos</h1>
          <p className="text-sm text-muted-foreground">
            Documentos de <span className="font-medium text-foreground">{condominium.name}</span>.
          </p>
        </div>
        <Button asChild>
          <Link href={`/condominios/${condominiumId}/documentos/novo`}>Enviar documento</Link>
        </Button>
      </div>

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
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Nenhum documento cadastrado</CardTitle>
            <CardDescription>
              Envie o primeiro documento deste condomínio para começar a organizar os arquivos.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>
              Formatos aceitos: PDF, DOCX, XLSX, PPTX, TXT, PNG e JPG/JPEG, até 20 MB por arquivo.
            </p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href={`/condominios/${condominiumId}/documentos/novo`}>
                Enviar primeiro documento
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <>
          <ul className="grid max-w-3xl gap-3">
            {documents.map((document) => (
              <li key={document.id}>
                <Link
                  href={`/condominios/${condominiumId}/documentos/${document.id}`}
                  className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{document.title}</span>
                      <IndexingStatusBadge status={document.indexing_status} />
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {getDocumentTypeLabel(document.mime_type)} ·{" "}
                      {formatFileSize(document.size_bytes)} · {formatDateTime(document.created_at)}{" "}
                      · {document.uploaded_by_name}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                    Ver detalhes
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Paginação dos documentos"
              className="flex max-w-3xl items-center justify-between gap-3 text-sm"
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

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Megaphone, Plus } from "lucide-react";

import { AnnouncementStatusBadge } from "@/components/announcements/announcement-status-badge";
import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { ListRow } from "@/components/shared/list-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ANNOUNCEMENT_PAGE_SIZE,
  ANNOUNCEMENT_SUBJECT_OPTIONS,
} from "@/lib/announcements/constants";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { announcementSearchSchema } from "@/lib/validation/announcement";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { listAnnouncements } from "@/server/announcements/service";
import type { AnnouncementListItem } from "@/server/announcements/types";
import { getCondominiumForOrganization } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Comunicados do condomínio",
};

export const dynamic = "force-dynamic";

interface AnnouncementsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    subject?: string | string[];
    page?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AnnouncementsPage({ params, searchParams }: AnnouncementsPageProps) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawId}/comunicados`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const parsedFilters = announcementSearchSchema.safeParse({
    q: firstParam(query.q),
    status: firstParam(query.status),
    subject: firstParam(query.subject),
    page: firstParam(query.page),
  });
  const filters = parsedFilters.success ? parsedFilters.data : {};
  const currentPage = filters.page ?? 1;

  let condominium: { id: string; name: string } | null = null;
  let announcements: AnnouncementListItem[] = [];
  let total = 0;
  let page = currentPage;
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
          operation: "view_announcements",
          attempted_resource_type: "condominium",
          attempted_resource_id: condominiumId,
          reason: "not_found_or_forbidden",
        },
      });
      notFound();
    }

    const result = await listAnnouncements(supabase, condominiumId, {
      page: currentPage,
      pageSize: ANNOUNCEMENT_PAGE_SIZE,
      q: filters.q,
      status: filters.status ?? "all",
      subject: filters.subject,
    });
    announcements = result.items;
    total = result.total;
    page = result.page;
  } catch {
    loadFailed = true;
  }

  if (loadFailed || !condominium) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar os comunicados"
          description="Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}/comunicados`}
          action={
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}`}>Voltar para o condomínio</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const activeStatus = filters.status ?? "all";
  const searchValue = filters.q ?? "";
  const subjectValue = filters.subject ?? "";
  const hasFilters =
    searchValue.trim().length > 0 || activeStatus !== "all" || subjectValue.trim().length > 0;
  const totalPages = Math.max(1, Math.ceil(total / ANNOUNCEMENT_PAGE_SIZE));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  function pageHref(targetPage: number): string {
    const params = new URLSearchParams();
    if (searchValue.trim()) params.set("q", searchValue.trim());
    if (activeStatus !== "all") params.set("status", activeStatus);
    if (subjectValue.trim()) params.set("subject", subjectValue.trim());
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return `/condominios/${condominiumId}/comunicados${qs ? `?${qs}` : ""}`;
  }

  const baseHref = `/condominios/${condominiumId}/comunicados`;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="announcements"
        actions={
          <Button asChild>
            <Link href={`${baseHref}/novo`}>
              <Plus className="size-4" aria-hidden="true" />
              Novo comunicado
            </Link>
          </Button>
        }
      />

      <form method="get" action={baseHref} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="announcement-search">Buscar por título</Label>
          <Input
            id="announcement-search"
            type="search"
            name="q"
            defaultValue={searchValue}
            maxLength={100}
            placeholder="Título do comunicado"
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-44">
          <Label htmlFor="announcement-status-filter">Status</Label>
          <select
            id="announcement-status-filter"
            name="status"
            defaultValue={activeStatus}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="all">Todos</option>
            <option value="draft">Rascunho</option>
            <option value="approved">Aprovado</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-56">
          <Label htmlFor="announcement-subject-filter">Assunto</Label>
          <Input
            id="announcement-subject-filter"
            type="text"
            name="subject"
            defaultValue={subjectValue}
            maxLength={100}
            list="announcement-subject-options"
            placeholder="Ex.: Avisos de manutenção"
          />
          <datalist id="announcement-subject-options">
            {ANNOUNCEMENT_SUBJECT_OPTIONS.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="outline" className="h-11 sm:h-10">
            Filtrar
          </Button>
          {hasFilters ? (
            <Button asChild variant="ghost" className="h-11 sm:h-10">
              <Link href={baseHref}>Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      </form>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {total} comunicado(s) encontrado(s)
      </p>

      {total === 0 && !hasFilters ? (
        <EmptyState
          icon={<Megaphone />}
          title="Nenhum comunicado cadastrado"
          description="Crie o primeiro comunicado deste condomínio com apoio da IA, revise e aprove antes de compartilhar."
          action={
            <Button asChild>
              <Link href={`${baseHref}/novo`}>Criar primeiro comunicado</Link>
            </Button>
          }
        />
      ) : announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone />}
          title="Nenhum comunicado encontrado"
          description="Ajuste a busca ou os filtros para ver outros comunicados."
          action={
            <Button asChild variant="outline">
              <Link href={baseHref}>Limpar filtros</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <Table>
                <TableCaption className="sr-only">
                  Comunicados do condomínio nesta página
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Autor</TableHead>
                    <TableHead>Atualizado em</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {announcements.map((announcement) => (
                    <TableRow key={announcement.id}>
                      <TableCell className="max-w-64">
                        <Link
                          href={`${baseHref}/${announcement.id}`}
                          className="line-clamp-2 font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          {announcement.title}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-48 text-sm text-muted-foreground">
                        <span className="line-clamp-2">{announcement.subject}</span>
                      </TableCell>
                      <TableCell>
                        <AnnouncementStatusBadge status={announcement.status} />
                      </TableCell>
                      <TableCell className="max-w-36 truncate text-sm text-muted-foreground">
                        {announcement.created_by_name}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatDateTimePtBr(announcement.updated_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="icon" className="size-9">
                          <Link
                            href={`${baseHref}/${announcement.id}`}
                            aria-label={`Ver comunicado ${announcement.title}`}
                          >
                            <ChevronRight className="size-4" aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {announcements.map((announcement) => (
              <li key={announcement.id}>
                <ListRow
                  href={`${baseHref}/${announcement.id}`}
                  title={
                    <>
                      <span className="min-w-0 truncate">{announcement.title}</span>
                      <AnnouncementStatusBadge status={announcement.status} />
                    </>
                  }
                  description={announcement.subject}
                  meta={`${announcement.created_by_name} · Atualizado em ${formatDateTimePtBr(announcement.updated_at)}`}
                  trailing={<ChevronRight className="size-4" aria-hidden="true" />}
                />
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Paginação dos comunicados"
              className="flex items-center justify-between gap-3 text-sm"
            >
              {hasPrevious ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageHref(page - 1)}>Página anterior</Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Página {page} de {totalPages}
              </span>
              {hasNext ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageHref(page + 1)}>Próxima página</Link>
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

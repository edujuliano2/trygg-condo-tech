import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, ChevronRight, Plus } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { MinuteStatusBadge } from "@/components/minutes/minute-status-badge";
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
  MINUTE_MEETING_TYPE_LABELS,
  MINUTE_MEETING_TYPE_VALUES,
  MINUTE_PAGE_SIZE,
  getMinuteMeetingTypeLabel,
} from "@/lib/minutes/constants";
import { formatDateOnlyPtBr } from "@/lib/validation/date-only";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { minuteSearchSchema } from "@/lib/validation/minute";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { listMinutes } from "@/server/minutes/service";
import type { MinuteListItem } from "@/server/minutes/types";

export const metadata: Metadata = {
  title: "Atas do condomínio",
};

export const dynamic = "force-dynamic";

interface MinutesPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string | string[];
    type?: string | string[];
    status?: string | string[];
    from?: string | string[];
    to?: string | string[];
    page?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MinutesPage({ params, searchParams }: MinutesPageProps) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawId}/atas`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const parsedFilters = minuteSearchSchema.safeParse({
    q: firstParam(query.q),
    type: firstParam(query.type),
    status: firstParam(query.status),
    from: firstParam(query.from),
    to: firstParam(query.to),
    page: firstParam(query.page),
  });
  const filters = parsedFilters.success ? parsedFilters.data : {};
  const currentPage = filters.page ?? 1;

  let condominium: { id: string; name: string } | null = null;
  let minutes: MinuteListItem[] = [];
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
          operation: "view_minutes",
          attempted_resource_type: "condominium",
          attempted_resource_id: condominiumId,
          reason: "not_found_or_forbidden",
        },
      });
      notFound();
    }

    const result = await listMinutes(supabase, condominiumId, {
      page: currentPage,
      pageSize: MINUTE_PAGE_SIZE,
      q: filters.q,
      status: filters.status ?? "all",
      type: filters.type ?? "all",
      from: filters.from,
      to: filters.to,
    });
    minutes = result.items;
    total = result.total;
    page = result.page;
  } catch {
    loadFailed = true;
  }

  if (loadFailed || !condominium) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar as atas"
          description="Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}/atas`}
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
  const activeType = filters.type ?? "all";
  const searchValue = filters.q ?? "";
  const fromValue = filters.from ?? "";
  const toValue = filters.to ?? "";
  const hasFilters =
    searchValue.trim().length > 0 ||
    activeStatus !== "all" ||
    activeType !== "all" ||
    fromValue.length > 0 ||
    toValue.length > 0;
  const totalPages = Math.max(1, Math.ceil(total / MINUTE_PAGE_SIZE));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  function pageHref(targetPage: number): string {
    const params = new URLSearchParams();
    if (searchValue.trim()) params.set("q", searchValue.trim());
    if (activeType !== "all") params.set("type", activeType);
    if (activeStatus !== "all") params.set("status", activeStatus);
    if (fromValue) params.set("from", fromValue);
    if (toValue) params.set("to", toValue);
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return `/condominios/${condominiumId}/atas${qs ? `?${qs}` : ""}`;
  }

  const baseHref = `/condominios/${condominiumId}/atas`;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="minutes"
        actions={
          <Button asChild>
            <Link href={`${baseHref}/nova`}>
              <Plus className="size-4" aria-hidden="true" />
              Nova ata
            </Link>
          </Button>
        }
      />

      <form
        method="get"
        action={baseHref}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap"
      >
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <Label htmlFor="minute-search">Buscar por título</Label>
          <Input
            id="minute-search"
            type="search"
            name="q"
            defaultValue={searchValue}
            maxLength={100}
            placeholder="Título da ata"
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-48">
          <Label htmlFor="minute-type-filter">Tipo</Label>
          <select
            id="minute-type-filter"
            name="type"
            defaultValue={activeType}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="all">Todos</option>
            {MINUTE_MEETING_TYPE_VALUES.map((option) => (
              <option key={option} value={option}>
                {MINUTE_MEETING_TYPE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-40">
          <Label htmlFor="minute-status-filter">Status</Label>
          <select
            id="minute-status-filter"
            name="status"
            defaultValue={activeStatus}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="all">Todos</option>
            <option value="draft">Rascunho</option>
            <option value="approved">Aprovada</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-40">
          <Label htmlFor="minute-from-filter">Data da reunião de</Label>
          <Input id="minute-from-filter" type="date" name="from" defaultValue={fromValue} />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-40">
          <Label htmlFor="minute-to-filter">até</Label>
          <Input id="minute-to-filter" type="date" name="to" defaultValue={toValue} />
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
        {total} ata(s) encontrada(s)
      </p>

      {total === 0 && !hasFilters ? (
        <EmptyState
          icon={<BookOpen />}
          title="Nenhuma ata cadastrada"
          description="Crie a primeira ata deste condomínio a partir dos dados da reunião, revise e aprove antes de imprimir."
          action={
            <Button asChild>
              <Link href={`${baseHref}/nova`}>Criar primeira ata</Link>
            </Button>
          }
        />
      ) : minutes.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title="Nenhuma ata encontrada"
          description="Ajuste a busca ou os filtros para ver outras atas."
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
                <TableCaption className="sr-only">Atas do condomínio nesta página</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Data da reunião</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Autor</TableHead>
                    <TableHead>Atualizado em</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {minutes.map((minute) => (
                    <TableRow key={minute.id}>
                      <TableCell className="max-w-64">
                        <Link
                          href={`${baseHref}/${minute.id}`}
                          className="line-clamp-2 font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          {minute.title}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-40 text-sm text-muted-foreground">
                        <span className="line-clamp-2">
                          {getMinuteMeetingTypeLabel(
                            minute.meeting_type,
                            minute.meeting_type_other,
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatDateOnlyPtBr(minute.meeting_date)}
                      </TableCell>
                      <TableCell>
                        <MinuteStatusBadge status={minute.status} />
                      </TableCell>
                      <TableCell className="max-w-36 truncate text-sm text-muted-foreground">
                        {minute.created_by_name}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatDateTimePtBr(minute.updated_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="icon" className="size-9">
                          <Link
                            href={`${baseHref}/${minute.id}`}
                            aria-label={`Ver ata ${minute.title}`}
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
            {minutes.map((minute) => (
              <li key={minute.id}>
                <ListRow
                  href={`${baseHref}/${minute.id}`}
                  title={
                    <>
                      <span className="min-w-0 truncate">{minute.title}</span>
                      <MinuteStatusBadge status={minute.status} />
                    </>
                  }
                  description={`${getMinuteMeetingTypeLabel(minute.meeting_type, minute.meeting_type_other)} · Reunião em ${formatDateOnlyPtBr(minute.meeting_date)}`}
                  meta={`${minute.created_by_name} · Atualizado em ${formatDateTimePtBr(minute.updated_at)}`}
                  trailing={<ChevronRight className="size-4" aria-hidden="true" />}
                />
              </li>
            ))}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Paginação das atas"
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

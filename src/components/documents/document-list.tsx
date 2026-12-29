"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, FileText, Filter, Search, X } from "lucide-react";

import { IndexingStatusBadge } from "@/components/documents/indexing-status-badge";
import { ListRow } from "@/components/shared/list-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFileSize, getDocumentTypeLabel } from "@/lib/documents/file-types";
import { formatDateTimePtBr, normalizeSearchText } from "@/lib/format";
import type { DocumentListItem } from "@/server/documents/service";

type StatusFilter = "all" | "indexed" | "in_progress" | "failed" | "not_indexed";

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: "Todos os estados",
  indexed: "Indexado",
  in_progress: "Em indexação",
  failed: "Falha na indexação",
  not_indexed: "Não indexado",
};

const STATUS_FILTER_OPTIONS: StatusFilter[] = [
  "all",
  "indexed",
  "in_progress",
  "failed",
  "not_indexed",
];

function matchesStatusFilter(status: DocumentListItem["indexing_status"], filter: StatusFilter) {
  if (filter === "all") {
    return true;
  }

  if (filter === "in_progress") {
    return status === "pending" || status === "indexing";
  }

  return status === filter;
}

interface DocumentListProps {
  condominiumId: string;
  documents: DocumentListItem[];
}

export function DocumentList({ condominiumId, documents }: DocumentListProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const normalizedQuery = normalizeSearchText(query);

  const filtered = useMemo(() => {
    return documents.filter((document) => {
      if (!matchesStatusFilter(document.indexing_status, statusFilter)) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = normalizeSearchText(
        `${document.title} ${document.original_filename} ${document.uploaded_by_name}`,
      );
      return haystack.includes(normalizedQuery);
    });
  }, [documents, normalizedQuery, statusFilter]);

  const hasFilters = normalizedQuery.length > 0 || statusFilter !== "all";

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
  }

  function documentHref(documentId: string) {
    return `/condominios/${condominiumId}/documentos/${documentId}`;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="document-search">Buscar documentos</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="document-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Título, arquivo ou autor"
              className="pl-9"
            />
          </div>
        </div>

        <div className="hidden flex-col gap-1.5 sm:flex sm:w-56">
          <Label htmlFor="document-status-filter">Estado</Label>
          <select
            id="document-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {STATUS_FILTER_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {STATUS_FILTER_LABELS[option]}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:hidden">
          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" className="h-11 w-full">
                <Filter className="size-4" aria-hidden="true" />
                Filtros
                {statusFilter !== "all" ? " (1)" : ""}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="gap-0 p-0 pb-[env(safe-area-inset-bottom)]">
              <SheetHeader className="border-b border-border px-4 py-4">
                <SheetTitle>Filtrar documentos</SheetTitle>
                <SheetDescription>
                  Escolha o estado de indexação para refinar a lista desta página.
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-2 p-4">
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={statusFilter === option}
                    onClick={() => {
                      setStatusFilter(option);
                      setFiltersOpen(false);
                    }}
                    className={
                      statusFilter === option
                        ? "flex min-h-11 items-center justify-between rounded-md border border-primary/40 bg-accent px-3 text-sm font-medium text-foreground"
                        : "flex min-h-11 items-center justify-between rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:bg-accent/50"
                    }
                  >
                    <span>{STATUS_FILTER_LABELS[option]}</span>
                    {statusFilter === option ? (
                      <span aria-hidden="true" className="text-copper">
                        ✓
                      </span>
                    ) : null}
                  </button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    clearFilters();
                    setFiltersOpen(false);
                  }}
                  className="mt-2 h-11 sm:h-10"
                >
                  <X className="size-4" aria-hidden="true" />
                  Limpar filtros
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {filtered.length} de {documents.length} documento(s) nesta página
        </p>
        {hasFilters ? (
          <Button type="button" variant="link" size="sm" onClick={clearFilters}>
            Limpar filtros
          </Button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-8 text-center">
          <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">Nenhum documento encontrado</p>
          <p className="text-xs text-muted-foreground">
            Ajuste a busca ou o estado selecionado para ver outros documentos desta página.
          </p>
          {hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <Table>
                <TableCaption className="sr-only">
                  Documentos do condomínio nesta página
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Tamanho</TableHead>
                    <TableHead>Enviado em</TableHead>
                    <TableHead>Enviado por</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((document) => (
                    <TableRow key={document.id}>
                      <TableCell className="max-w-64">
                        <Link
                          href={documentHref(document.id)}
                          className="line-clamp-2 font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          {document.title}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {document.original_filename}
                        </p>
                      </TableCell>
                      <TableCell>
                        <IndexingStatusBadge status={document.indexing_status} />
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {getDocumentTypeLabel(document.mime_type)}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatFileSize(document.size_bytes)}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatDateTimePtBr(document.created_at)}
                      </TableCell>
                      <TableCell className="max-w-40 truncate text-sm text-muted-foreground">
                        {document.uploaded_by_name}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="icon" className="size-9">
                          <Link
                            href={documentHref(document.id)}
                            aria-label={`Ver detalhes de ${document.title}`}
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
            {filtered.map((document) => (
              <li key={document.id}>
                <ListRow
                  href={documentHref(document.id)}
                  title={
                    <>
                      <span className="min-w-0 truncate">{document.title}</span>
                      <IndexingStatusBadge status={document.indexing_status} />
                    </>
                  }
                  description={`${getDocumentTypeLabel(document.mime_type)} · ${formatFileSize(document.size_bytes)} · ${document.uploaded_by_name}`}
                  meta={`Enviado em ${formatDateTimePtBr(document.created_at)}`}
                  trailing={<ChevronRight className="size-4" aria-hidden="true" />}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

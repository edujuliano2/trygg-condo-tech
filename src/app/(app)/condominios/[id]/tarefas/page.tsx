import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";
import { TaskPriorityBadge } from "@/components/tasks/task-priority-badge";
import { TaskRowActions } from "@/components/tasks/task-row-actions";
import { TaskStatusBadge } from "@/components/tasks/task-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { formatDateTimePtBr } from "@/lib/format";
import {
  TASK_PAGE_SIZE,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_VALUES,
  TASK_SORT_LABELS,
  TASK_SORT_VALUES,
  TASK_VIEW_LABELS,
  TASK_VIEW_VALUES,
  type TaskSort,
  type TaskView,
} from "@/lib/tasks/constants";
import { formatDateOnlyPtBr, todayInSaoPaulo } from "@/lib/validation/date-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { taskSearchSchema } from "@/lib/validation/task";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { getTaskViewCounts, isTaskOverdue, listTasks } from "@/server/tasks/service";
import type { TaskListItem, TaskViewCounts } from "@/server/tasks/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Tarefas do condomínio",
};

export const dynamic = "force-dynamic";

interface TasksPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    view?: string | string[];
    priority?: string | string[];
    q?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TasksPage({ params, searchParams }: TasksPageProps) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawId}/tarefas`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const parsedFilters = taskSearchSchema.safeParse({
    view: firstParam(query.view),
    priority: firstParam(query.priority),
    q: firstParam(query.q),
    sort: firstParam(query.sort),
    page: firstParam(query.page),
  });
  const filters = parsedFilters.success ? parsedFilters.data : {};
  const activeView: TaskView = filters.view ?? "pending";
  const activePriority = filters.priority ?? "all";
  const activeSort: TaskSort = filters.sort ?? "due_date";
  const searchValue = filters.q ?? "";
  const currentPage = filters.page ?? 1;
  const today = todayInSaoPaulo();

  let condominium: { id: string; name: string } | null = null;
  let tasks: TaskListItem[] = [];
  let total = 0;
  let page = currentPage;
  let counts: TaskViewCounts = { pending: 0, overdue: 0, done: 0 };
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
          operation: "view_tasks",
          attempted_resource_type: "condominium",
          attempted_resource_id: condominiumId,
          reason: "not_found_or_forbidden",
        },
      });
      notFound();
    }

    const [listResult, countsResult] = await Promise.all([
      listTasks(
        supabase,
        condominiumId,
        {
          view: activeView,
          priority: activePriority,
          q: filters.q,
          sort: activeSort,
          page: currentPage,
          pageSize: TASK_PAGE_SIZE,
        },
        today,
      ),
      getTaskViewCounts(supabase, condominiumId, today),
    ]);
    tasks = listResult.items;
    total = listResult.total;
    page = listResult.page;
    counts = countsResult;
  } catch {
    loadFailed = true;
  }

  if (loadFailed || !condominium) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar as tarefas"
          description="Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}/tarefas`}
          action={
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}`}>Voltar para o condomínio</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const baseHref = `/condominios/${condominiumId}/tarefas`;
  const hasFilters = searchValue.trim().length > 0 || activePriority !== "all";
  const totalTasks = counts.pending + counts.done;
  const totalPages = Math.max(1, Math.ceil(total / TASK_PAGE_SIZE));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  function viewHref(targetView: TaskView): string {
    const params = new URLSearchParams();
    if (targetView !== "pending") params.set("view", targetView);
    if (activePriority !== "all") params.set("priority", activePriority);
    if (searchValue.trim()) params.set("q", searchValue.trim());
    if (activeSort !== "due_date") params.set("sort", activeSort);
    const qs = params.toString();
    return `${baseHref}${qs ? `?${qs}` : ""}`;
  }

  function pageHref(targetPage: number): string {
    const params = new URLSearchParams();
    if (activeView !== "pending") params.set("view", activeView);
    if (activePriority !== "all") params.set("priority", activePriority);
    if (searchValue.trim()) params.set("q", searchValue.trim());
    if (activeSort !== "due_date") params.set("sort", activeSort);
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return `${baseHref}${qs ? `?${qs}` : ""}`;
  }

  const clearFiltersHref = activeView === "pending" ? baseHref : `${baseHref}?view=${activeView}`;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="tasks"
        actions={<CreateTaskDialog condominiumId={condominiumId} />}
      />

      <nav aria-label="Visões de tarefas">
        <ul className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {TASK_VIEW_VALUES.map((view) => {
            const isActive = view === activeView;
            return (
              <li key={view}>
                <Link
                  href={viewHref(view)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:h-9",
                    isActive
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {TASK_VIEW_LABELS[view]}
                  <span className="text-xs text-muted-foreground" aria-hidden="true">
                    ({counts[view]})
                  </span>
                  <span className="sr-only">{counts[view]} tarefa(s)</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form
        method="get"
        action={baseHref}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap"
      >
        <input type="hidden" name="view" value={activeView} />
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <Label htmlFor="task-search">Buscar por título</Label>
          <Input
            id="task-search"
            type="search"
            name="q"
            defaultValue={searchValue}
            maxLength={100}
            placeholder="Título da tarefa"
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-44">
          <Label htmlFor="task-priority-filter">Prioridade</Label>
          <select
            id="task-priority-filter"
            name="priority"
            defaultValue={activePriority}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="all">Todas</option>
            {TASK_PRIORITY_VALUES.map((option) => (
              <option key={option} value={option}>
                {TASK_PRIORITY_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-64">
          <Label htmlFor="task-sort-filter">Ordenar por</Label>
          <select
            id="task-sort-filter"
            name="sort"
            defaultValue={activeSort}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {TASK_SORT_VALUES.map((option) => (
              <option key={option} value={option}>
                {TASK_SORT_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="outline" className="h-11 sm:h-10">
            Filtrar
          </Button>
          {hasFilters ? (
            <Button asChild variant="ghost" className="h-11 sm:h-10">
              <Link href={clearFiltersHref}>Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      </form>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {total} tarefa(s) em {TASK_VIEW_LABELS[activeView].toLowerCase()}
      </p>

      {total === 0 && totalTasks === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title="Nenhuma tarefa cadastrada"
          description="Crie a primeira tarefa deste condomínio para organizar pendências e prazos."
          action={<CreateTaskDialog condominiumId={condominiumId} />}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title="Nenhuma tarefa encontrada"
          description={
            hasFilters
              ? "Ajuste a busca ou os filtros para ver outras tarefas."
              : `Não há tarefas na visão ${TASK_VIEW_LABELS[activeView].toLowerCase()}.`
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href={clearFiltersHref}>Limpar filtros</Link>
              </Button>
            ) : (
              <CreateTaskDialog condominiumId={condominiumId} />
            )
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <Table>
                <TableCaption className="sr-only">Tarefas do condomínio nesta página</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((task) => {
                    const overdue = isTaskOverdue(task, today);
                    return (
                      <TableRow key={task.id}>
                        <TableCell className="max-w-64">
                          <p className="font-medium break-words">{task.title}</p>
                          {task.description ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                              {task.description}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <TaskPriorityBadge priority={task.priority} />
                        </TableCell>
                        <TableCell>
                          <TaskStatusBadge status={task.status} />
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={
                                overdue
                                  ? "font-medium text-warning-strong"
                                  : "text-muted-foreground"
                              }
                            >
                              {task.due_date ? formatDateOnlyPtBr(task.due_date) : "Sem prazo"}
                            </span>
                            {overdue ? <Badge variant="warning">Atrasada</Badge> : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <TaskRowActions condominiumId={condominiumId} task={task} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {tasks.map((task) => {
              const overdue = isTaskOverdue(task, today);
              return (
                <li
                  key={task.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-xs"
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium break-words">{task.title}</p>
                      <TaskPriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                      {overdue ? <Badge variant="warning">Atrasada</Badge> : null}
                    </div>
                    {task.description ? (
                      <p className="text-sm break-words whitespace-pre-line text-muted-foreground">
                        {task.description}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      Prazo: {task.due_date ? formatDateOnlyPtBr(task.due_date) : "Sem prazo"} ·
                      Atualizada em {formatDateTimePtBr(task.updated_at)} · {task.created_by_name}
                    </p>
                  </div>
                  <TaskRowActions condominiumId={condominiumId} task={task} />
                </li>
              );
            })}
          </ul>

          {totalPages > 1 ? (
            <nav
              aria-label="Paginação das tarefas"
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

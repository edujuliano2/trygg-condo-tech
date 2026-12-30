import "server-only";

import { AppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { todayInSaoPaulo } from "@/lib/validation/date-only";
import {
  TASK_PAGE_SIZE,
  type TaskPriority,
  type TaskSort,
  type TaskStatus,
  type TaskView,
} from "@/lib/tasks/constants";
import type {
  TaskErrorCode,
  TaskListItem,
  TaskListOptions,
  TaskListResult,
  TaskMutationOutcome,
  TaskRow,
  TaskViewCounts,
} from "@/server/tasks/types";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const TASK_SELECT =
  "id, condominium_id, title, description, due_date, priority, status, completed_at, lock_version, created_by_name, created_at, updated_at";

export const TASK_MESSAGES = {
  NOT_FOUND: "Tarefa não encontrada.",
  CONFLICT: "Esta tarefa foi alterada após a sua abertura. Recarregue a página e tente novamente.",
  INVALID_DATA: "Dados da tarefa inválidos. Verifique os campos e tente novamente.",
  SERVICE_UNAVAILABLE: "Não foi possível concluir a operação agora. Tente novamente em instantes.",
  CREATE_SUCCESS: "Tarefa criada com sucesso.",
  UPDATE_SUCCESS: "Tarefa atualizada com sucesso.",
  STATUS_SUCCESS: "Status da tarefa atualizado.",
  COMPLETE_SUCCESS: "Tarefa concluída com sucesso.",
  DELETE_SUCCESS: "Tarefa excluída com sucesso.",
} as const;

function normalizePriority(value: unknown): TaskPriority {
  return value === "low" || value === "high" ? value : "medium";
}

function normalizeStatus(value: unknown): TaskStatus {
  if (value === "in_progress" || value === "done") {
    return value;
  }
  return "pending";
}

function normalizeTaskRow(row: Record<string, unknown>): TaskRow {
  return {
    id: String(row.id ?? ""),
    condominium_id: String(row.condominium_id ?? ""),
    title: String(row.title ?? ""),
    description: typeof row.description === "string" ? row.description : null,
    due_date: typeof row.due_date === "string" ? row.due_date : null,
    priority: normalizePriority(row.priority),
    status: normalizeStatus(row.status),
    completed_at: typeof row.completed_at === "string" ? row.completed_at : null,
    lock_version: Number(row.lock_version ?? 1),
    created_by_name: String(row.created_by_name ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function isTaskOverdue(
  task: { due_date?: string | null; status?: TaskStatus | string | null },
  today: string,
): boolean {
  return Boolean(task.due_date && task.due_date < today && task.status !== "done");
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export async function listTasks(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  options: TaskListOptions = {},
  today: string = todayInSaoPaulo(),
): Promise<TaskListResult> {
  const page =
    Number.isFinite(options.page) && (options.page ?? 0) >= 1 ? Math.floor(options.page ?? 1) : 1;
  const pageSize = Math.min(
    Math.max(Math.floor(options.pageSize ?? TASK_PAGE_SIZE) || TASK_PAGE_SIZE, 1),
    50,
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const view: TaskView = options.view ?? "pending";
  const sort: TaskSort = options.sort ?? "due_date";

  let query = supabase
    .from("tasks")
    .select(TASK_SELECT, { count: "exact" })
    .eq("condominium_id", condominiumId);

  if (options.priority && options.priority !== "all") {
    query = query.eq("priority", options.priority);
  }

  const search = options.q?.trim();
  if (search) {
    query = query.ilike("title", `%${escapeIlike(search)}%`);
  }

  if (view === "pending") {
    query = query.in("status", ["pending", "in_progress"]);
  } else if (view === "overdue") {
    query = query.neq("status", "done").lt("due_date", today);
  } else {
    query = query.eq("status", "done");
  }

  if (sort === "priority") {
    query = query
      .order("priority", { ascending: false })
      .order("due_date", { ascending: true, nullsFirst: false });
  } else if (sort === "updated_at") {
    query = query.order("updated_at", { ascending: false });
  } else {
    query = query
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("updated_at", { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    logger.error("tasks.list_failed", {
      errorCode: "TASKS_LIST_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  const items = ((data ?? []) as unknown as Array<Record<string, unknown>>).map(normalizeTaskRow);
  return { items, total: count ?? items.length, page, pageSize };
}

export async function getTaskViewCounts(
  supabase: ServerSupabaseClient,
  condominiumId: string,
  today: string = todayInSaoPaulo(),
): Promise<TaskViewCounts> {
  const pendingQuery = supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("condominium_id", condominiumId)
    .in("status", ["pending", "in_progress"]);
  const overdueQuery = supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("condominium_id", condominiumId)
    .neq("status", "done")
    .lt("due_date", today);
  const doneQuery = supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("condominium_id", condominiumId)
    .eq("status", "done");

  const [pendingResult, overdueResult, doneResult] = await Promise.all([
    pendingQuery,
    overdueQuery,
    doneQuery,
  ]);

  const error = pendingResult.error ?? overdueResult.error ?? doneResult.error;

  if (error) {
    logger.error("tasks.counts_failed", {
      errorCode: "TASKS_COUNTS_FAILED",
      ...describeError(error),
    });
    throw new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return {
    pending: pendingResult.count ?? 0,
    overdue: overdueResult.count ?? 0,
    done: doneResult.count ?? 0,
  };
}

function errorRecord(error: unknown): { code?: string; message?: string } {
  return (error ?? {}) as { code?: string; message?: string };
}

function mapRpcFailure(
  error: unknown,
  fallbackMessage: string,
): { code: TaskErrorCode; message: string } {
  const record = errorRecord(error);
  const message = (record.message ?? "").toLowerCase();

  if (record.code === "42501" || record.code === "P0002" || message.includes("not_found")) {
    return { code: "NOT_FOUND", message: TASK_MESSAGES.NOT_FOUND };
  }

  if (record.code === "22023" || message.includes("invalid_")) {
    return { code: "VALIDATION_ERROR", message: TASK_MESSAGES.INVALID_DATA };
  }

  return { code: "SERVICE_UNAVAILABLE", message: fallbackMessage };
}

function parseMutationResult(data: unknown, successMessage: string): TaskMutationOutcome {
  const result = (data ?? {}) as Record<string, unknown>;

  if (result.ok === false && result.reason === "conflict") {
    return {
      ok: false,
      code: "CONFLICT",
      message: TASK_MESSAGES.CONFLICT,
      currentLockVersion:
        typeof result.current_lock_version === "number" ? result.current_lock_version : undefined,
    };
  }

  if (result.ok !== true) {
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: TASK_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }

  return {
    ok: true,
    message: successMessage,
    taskId: typeof result.task_id === "string" ? result.task_id : undefined,
    lockVersion: typeof result.lock_version === "number" ? result.lock_version : undefined,
    status: typeof result.status === "string" ? normalizeStatus(result.status) : undefined,
  };
}

export async function createTask(
  supabase: ServerSupabaseClient,
  input: {
    condominiumId: string;
    title: string;
    description: string | null;
    dueDate: string | null;
    priority: TaskPriority;
  },
): Promise<TaskMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("create_task", {
      p_condominium_id: input.condominiumId,
      p_title: input.title,
      p_description: input.description,
      p_due_date: input.dueDate,
      p_priority: input.priority,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, TASK_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, TASK_MESSAGES.CREATE_SUCCESS);
  } catch (error) {
    logger.error("tasks.create_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: TASK_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function updateTask(
  supabase: ServerSupabaseClient,
  input: {
    condominiumId: string;
    taskId: string;
    expectedLockVersion: number;
    title: string;
    description: string | null;
    dueDate: string | null;
    priority: TaskPriority;
  },
): Promise<TaskMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("update_task", {
      p_task_id: input.taskId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
      p_title: input.title,
      p_description: input.description,
      p_due_date: input.dueDate,
      p_priority: input.priority,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, TASK_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(data, TASK_MESSAGES.UPDATE_SUCCESS);
  } catch (error) {
    logger.error("tasks.update_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: TASK_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function updateTaskStatus(
  supabase: ServerSupabaseClient,
  input: {
    condominiumId: string;
    taskId: string;
    expectedLockVersion: number;
    status: TaskStatus;
  },
): Promise<TaskMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("update_task_status", {
      p_task_id: input.taskId,
      p_condominium_id: input.condominiumId,
      p_expected_lock_version: input.expectedLockVersion,
      p_status: input.status,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, TASK_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    return parseMutationResult(
      data,
      input.status === "done" ? TASK_MESSAGES.COMPLETE_SUCCESS : TASK_MESSAGES.STATUS_SUCCESS,
    );
  } catch (error) {
    logger.error("tasks.status_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: TASK_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export async function deleteTask(
  supabase: ServerSupabaseClient,
  input: { taskId: string; condominiumId: string },
): Promise<TaskMutationOutcome> {
  try {
    const { data, error } = await supabase.rpc("delete_task", {
      p_task_id: input.taskId,
      p_condominium_id: input.condominiumId,
    });

    if (error) {
      return { ok: false, ...mapRpcFailure(error, TASK_MESSAGES.SERVICE_UNAVAILABLE) };
    }

    if (data !== true) {
      return { ok: false, code: "NOT_FOUND", message: TASK_MESSAGES.NOT_FOUND };
    }

    return { ok: true, message: TASK_MESSAGES.DELETE_SUCCESS };
  } catch (error) {
    logger.error("tasks.delete_failed", describeError(error));
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      message: TASK_MESSAGES.SERVICE_UNAVAILABLE,
    };
  }
}

export type { TaskListItem };

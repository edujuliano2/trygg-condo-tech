import type { TaskPriority, TaskSort, TaskStatus, TaskView } from "@/lib/tasks/constants";

export interface TaskRow {
  id: string;
  condominium_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  completed_at: string | null;
  lock_version: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export type TaskListItem = TaskRow;

export interface TaskViewCounts {
  pending: number;
  overdue: number;
  done: number;
}

export interface TaskListOptions {
  view?: TaskView;
  priority?: "all" | TaskPriority;
  q?: string;
  sort?: TaskSort;
  page?: number;
  pageSize?: number;
}

export interface TaskListResult {
  items: TaskListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TaskActionState {
  ok: boolean;
  message?: string;
  formError?: string;
  fieldErrors?: Record<string, string[]>;
  conflict?: boolean;
  taskId?: string;
  status?: TaskStatus;
  lockVersion?: number;
  currentLockVersion?: number;
}

export type TaskErrorCode = "NOT_FOUND" | "CONFLICT" | "VALIDATION_ERROR" | "SERVICE_UNAVAILABLE";

export type TaskMutationOutcome =
  | {
      ok: true;
      message?: string;
      taskId?: string;
      lockVersion?: number;
      status?: TaskStatus;
    }
  | {
      ok: false;
      code: TaskErrorCode;
      message: string;
      currentLockVersion?: number;
    };

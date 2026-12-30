/**
 * Constantes do Incremento 5 — Tarefas e pendências (D-48 a D-52, D-58).
 */

export const TASK_TITLE_MIN_CHARS = 1;
export const TASK_TITLE_MAX_CHARS = 150;
export const TASK_DESCRIPTION_MAX_CHARS = 2000;
export const TASK_PAGE_SIZE = 20;
export const TASK_APP_TIME_ZONE = "America/Sao_Paulo";

export const TASK_PRIORITY_VALUES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITY_VALUES)[number];

export const TASK_STATUS_VALUES = ["pending", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];

export const TASK_VIEW_VALUES = ["pending", "overdue", "done"] as const;
export type TaskView = (typeof TASK_VIEW_VALUES)[number];

export const TASK_SORT_VALUES = ["due_date", "priority", "updated_at"] as const;
export type TaskSort = (typeof TASK_SORT_VALUES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Pendente",
  in_progress: "Em andamento",
  done: "Concluída",
};

export const TASK_VIEW_LABELS: Record<TaskView, string> = {
  pending: "Pendentes",
  overdue: "Atrasadas",
  done: "Concluídas",
};

export const TASK_SORT_LABELS: Record<TaskSort, string> = {
  due_date: "Prazo (mais próximo primeiro)",
  priority: "Prioridade (maior primeiro)",
  updated_at: "Atualização (mais recente primeiro)",
};

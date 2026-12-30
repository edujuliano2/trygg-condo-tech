import { Badge } from "@/components/ui/badge";
import { TASK_STATUS_LABELS, type TaskStatus } from "@/lib/tasks/constants";

interface TaskStatusBadgeProps {
  status: TaskStatus | string | null | undefined;
  className?: string;
}

export function TaskStatusBadge({ status, className }: TaskStatusBadgeProps) {
  const normalized: TaskStatus = status === "in_progress" || status === "done" ? status : "pending";
  const variant =
    normalized === "done" ? "success" : normalized === "in_progress" ? "copper" : "secondary";

  return (
    <Badge variant={variant} className={className} data-slot="task-status-badge">
      {TASK_STATUS_LABELS[normalized]}
    </Badge>
  );
}

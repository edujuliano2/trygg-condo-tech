import { Badge } from "@/components/ui/badge";
import { TASK_PRIORITY_LABELS, type TaskPriority } from "@/lib/tasks/constants";

interface TaskPriorityBadgeProps {
  priority: TaskPriority | string | null | undefined;
  className?: string;
}

export function TaskPriorityBadge({ priority, className }: TaskPriorityBadgeProps) {
  const normalized: TaskPriority = priority === "low" || priority === "high" ? priority : "medium";
  const variant =
    normalized === "high" ? "warning" : normalized === "medium" ? "copper" : "secondary";

  return (
    <Badge variant={variant} className={className} data-slot="task-priority-badge">
      {TASK_PRIORITY_LABELS[normalized]}
    </Badge>
  );
}

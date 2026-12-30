"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Play, RotateCcw } from "lucide-react";

import { updateTaskStatusAction } from "@/app/(app)/condominios/[id]/tarefas/actions";
import { DeleteTaskDialog } from "@/components/tasks/delete-task-dialog";
import { EditTaskDialog } from "@/components/tasks/edit-task-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/lib/tasks/constants";
import type { TaskRow } from "@/server/tasks/types";

interface TaskRowActionsProps {
  condominiumId: string;
  task: TaskRow;
}

export function TaskRowActions({ condominiumId, task }: TaskRowActionsProps) {
  const router = useRouter();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  async function changeStatus(target: TaskStatus) {
    if (isUpdating) {
      return;
    }

    setIsUpdating(true);
    setError(null);
    setConflict(false);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("taskId", task.id);
      formData.set("expectedLockVersion", String(task.lock_version));
      formData.set("status", target);

      const result = await updateTaskStatusAction(formData);

      if (!result.ok) {
        setConflict(Boolean(result.conflict));
        setError(
          result.formError ??
            "Não foi possível atualizar o status da tarefa agora. Tente novamente.",
        );
        return;
      }

      router.refresh();
    } catch {
      setError("Não foi possível atualizar o status da tarefa agora. Tente novamente.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {task.status === "pending" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 sm:h-10"
            onClick={() => changeStatus("in_progress")}
            disabled={isUpdating}
            aria-label={`Iniciar tarefa ${task.title}`}
          >
            <Play className="size-4" aria-hidden="true" />
            Iniciar
          </Button>
        ) : null}
        {task.status !== "done" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 sm:h-10"
            onClick={() => changeStatus("done")}
            disabled={isUpdating}
            aria-label={`Concluir tarefa ${task.title}`}
          >
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Concluir
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 sm:h-10"
            onClick={() => changeStatus("pending")}
            disabled={isUpdating}
            aria-label={`Reabrir tarefa ${task.title}`}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Reabrir
          </Button>
        )}
        <EditTaskDialog condominiumId={condominiumId} task={task} />
        <DeleteTaskDialog condominiumId={condominiumId} task={task} />
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {error}
            {conflict ? (
              <span className="mt-2 block">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.reload()}
                >
                  Recarregar tarefas
                </Button>
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}

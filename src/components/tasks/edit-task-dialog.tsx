"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";

import { TaskForm } from "@/components/tasks/task-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { TaskRow } from "@/server/tasks/types";

interface EditTaskDialogProps {
  condominiumId: string;
  task: TaskRow;
}

export function EditTaskDialog({ condominiumId, task }: EditTaskDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 sm:h-10"
          aria-label={`Editar tarefa ${task.title}`}
        >
          <Pencil className="size-4" aria-hidden="true" />
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar tarefa</DialogTitle>
          <DialogDescription>
            Atualize título, descrição, prazo ou prioridade. Se outra pessoa alterar esta tarefa, o
            sistema pedirá para recarregar antes de salvar.
          </DialogDescription>
        </DialogHeader>
        <TaskForm
          key={`${task.id}-${task.lock_version}`}
          condominiumId={condominiumId}
          task={task}
          onSuccess={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

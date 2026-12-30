"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save } from "lucide-react";

import { createTaskAction, updateTaskAction } from "@/app/(app)/condominios/[id]/tarefas/actions";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  TASK_DESCRIPTION_MAX_CHARS,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_VALUES,
  TASK_TITLE_MAX_CHARS,
  type TaskPriority,
} from "@/lib/tasks/constants";
import { isValidDateOnly } from "@/lib/validation/date-only";
import type { TaskRow } from "@/server/tasks/types";

interface TaskFormProps {
  condominiumId: string;
  task?: TaskRow | null;
  onSuccess: () => void;
  onCancel?: () => void;
  submitLabel?: string;
}

export function TaskForm({ condominiumId, task, onSuccess, onCancel, submitLabel }: TaskFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [priority, setPriority] = useState<string>(task?.priority ?? "medium");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function validate(): Record<string, string[]> {
    const errors: Record<string, string[]> = {};
    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      errors.title = ["Informe o título da tarefa."];
    } else if (trimmedTitle.length > TASK_TITLE_MAX_CHARS) {
      errors.title = [`O título deve ter no máximo ${TASK_TITLE_MAX_CHARS} caracteres.`];
    }

    if (description.trim().length > TASK_DESCRIPTION_MAX_CHARS) {
      errors.description = [
        `A descrição deve ter no máximo ${TASK_DESCRIPTION_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
      ];
    }

    if (dueDate.trim() && !isValidDateOnly(dueDate.trim())) {
      errors.dueDate = ["Informe um prazo válido."];
    }

    if (!TASK_PRIORITY_VALUES.includes(priority as TaskPriority)) {
      errors.priority = ["Selecione uma prioridade válida."];
    }

    return errors;
  }

  function focusFirstError(errors: Record<string, string[]>) {
    const order = ["title", "description", "dueDate", "priority"] as const;
    const first = order.find((field) => errors[field]?.[0]);
    if (!first) return;
    const ids: Record<string, string> = {
      title: "task-title",
      description: "task-description",
      dueDate: "task-due-date",
      priority: "task-priority",
    };
    document.getElementById(ids[first] ?? "")?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    setFormError(null);
    setConflict(false);
    setFieldErrors({});

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstError(errors);
      return;
    }

    setIsSaving(true);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("title", title);
      formData.set("description", description);
      formData.set("dueDate", dueDate);
      formData.set("priority", priority);

      let result;

      if (task) {
        formData.set("taskId", task.id);
        formData.set("expectedLockVersion", String(task.lock_version));
        result = await updateTaskAction(formData);
      } else {
        result = await createTaskAction(formData);
      }

      if (!result.ok) {
        const errorsFromAction = result.fieldErrors ?? {};
        setFieldErrors(errorsFromAction);
        setConflict(Boolean(result.conflict));
        setFormError(
          result.formError ??
            (Object.keys(errorsFromAction).length > 0
              ? null
              : "Não foi possível salvar a tarefa agora. Tente novamente em instantes."),
        );
        if (Object.keys(errorsFromAction).length > 0) {
          focusFirstError(errorsFromAction);
        }
        return;
      }

      onSuccess();
      router.refresh();
    } catch {
      setFormError("Não foi possível salvar a tarefa agora. Tente novamente em instantes.");
    } finally {
      setIsSaving(false);
    }
  }

  const errorFor = (field: string) => fieldErrors[field]?.[0] ?? null;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4" aria-busy={isSaving}>
      {formError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {formError}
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

      <div className="flex flex-col gap-2">
        <Label htmlFor="task-title">Título</Label>
        <Input
          id="task-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={TASK_TITLE_MAX_CHARS}
          disabled={isSaving}
          aria-required="true"
          aria-invalid={Boolean(errorFor("title")) || undefined}
          aria-describedby={errorFor("title") ? "task-title-error" : "task-title-hint"}
        />
        {errorFor("title") ? (
          <p id="task-title-error" role="alert" className="text-sm text-destructive-strong">
            {errorFor("title")}
          </p>
        ) : (
          <p id="task-title-hint" className="text-xs text-muted-foreground">
            Entre 1 e {TASK_TITLE_MAX_CHARS} caracteres.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="task-description">Descrição (opcional)</Label>
        <VoiceInput
          id="task-description"
          value={description}
          onChange={setDescription}
          rows={3}
          maxLength={TASK_DESCRIPTION_MAX_CHARS}
          condominiumId={condominiumId}
          label="descrição da tarefa"
          disabled={isSaving}
          aria-invalid={Boolean(errorFor("description")) || undefined}
          aria-describedby={
            errorFor("description") ? "task-description-error" : "task-description-hint"
          }
        />
        {errorFor("description") ? (
          <p id="task-description-error" role="alert" className="text-sm text-destructive-strong">
            {errorFor("description")}
          </p>
        ) : (
          <p id="task-description-hint" className="text-xs text-muted-foreground">
            Até {TASK_DESCRIPTION_MAX_CHARS.toLocaleString("pt-BR")} caracteres.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="task-due-date">Prazo (opcional)</Label>
          <Input
            id="task-due-date"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            disabled={isSaving}
            aria-invalid={Boolean(errorFor("dueDate")) || undefined}
            aria-describedby={errorFor("dueDate") ? "task-due-date-error" : undefined}
          />
          {errorFor("dueDate") ? (
            <p id="task-due-date-error" role="alert" className="text-sm text-destructive-strong">
              {errorFor("dueDate")}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="task-priority">Prioridade</Label>
          <select
            id="task-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            disabled={isSaving}
            aria-invalid={Boolean(errorFor("priority")) || undefined}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {TASK_PRIORITY_VALUES.map((option) => (
              <option key={option} value={option}>
                {TASK_PRIORITY_LABELS[option]}
              </option>
            ))}
          </select>
          {errorFor("priority") ? (
            <p id="task-priority-error" role="alert" className="text-sm text-destructive-strong">
              {errorFor("priority")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancelar
          </Button>
        ) : null}
        <Button type="submit" disabled={isSaving} className="h-11 sm:h-10">
          <Save className="size-4" aria-hidden="true" />
          {isSaving
            ? "Salvando..."
            : (submitLabel ?? (task ? "Salvar alterações" : "Criar tarefa"))}
        </Button>
      </div>
    </form>
  );
}

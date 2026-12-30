"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { AppError, toActionState } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import {
  createTaskSchema,
  taskActionIdsSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from "@/lib/validation/task";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { createTask, deleteTask, updateTask, updateTaskStatus } from "@/server/tasks/service";
import type { TaskActionState } from "@/server/tasks/types";

function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  operation: string;
  resourceType: "condominium" | "task";
  resourceId: string;
}): Promise<boolean> {
  logger.warn("security.access_denied", {
    userId: params.actorUserId,
    organizationId: params.organizationId,
    action: params.operation,
    errorCode: "NOT_FOUND",
  });

  return writeAuditLog({
    actorUserId: params.actorUserId,
    organizationId: params.organizationId,
    action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    metadata: {
      operation: params.operation,
      attempted_resource_type: params.resourceType,
      attempted_resource_id: params.resourceId,
      reason: "not_found_or_forbidden",
    },
  });
}

function captureException(error: unknown, errorCode: string, operation: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "tasks", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

function toActionError(error: AppError): TaskActionState {
  return { ...toActionState(error), ok: false };
}

function revalidateTaskPaths(condominiumId: string) {
  revalidatePath(`/condominios/${condominiumId}/tarefas`);
  revalidatePath("/painel");
}

export async function createTaskAction(formData: FormData): Promise<TaskActionState> {
  const parsed = createTaskSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    title: getFormString(formData, "title"),
    description: getFormString(formData, "description"),
    dueDate: getFormString(formData, "dueDate"),
    priority: getFormString(formData, "priority") || undefined,
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, title, description, dueDate, priority } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "create_task",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await createTask(auth.supabase, {
      condominiumId,
      title,
      description: description ?? null,
      dueDate: dueDate ?? null,
      priority,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "create_task",
          resourceType: "condominium",
          resourceId: condominiumId,
        });
      }

      return { ok: false, formError: outcome.message };
    }

    revalidateTaskPaths(condominiumId);

    return {
      ok: true,
      message: outcome.message,
      taskId: outcome.taskId,
      status: outcome.status,
      lockVersion: outcome.lockVersion,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("tasks.create_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "TASK_CREATE_FAILED",
      ...describeError(error),
    });
    captureException(error, "TASK_CREATE_FAILED", "create");
    return {
      ok: false,
      formError: "Não foi possível criar a tarefa agora. Tente novamente em instantes.",
    };
  }
}

export async function updateTaskAction(formData: FormData): Promise<TaskActionState> {
  const parsed = updateTaskSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    taskId: getFormString(formData, "taskId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
    title: getFormString(formData, "title"),
    description: getFormString(formData, "description"),
    dueDate: getFormString(formData, "dueDate"),
    priority: getFormString(formData, "priority"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, taskId, expectedLockVersion, title, description, dueDate, priority } =
    parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "update_task",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await updateTask(auth.supabase, {
      condominiumId,
      taskId,
      expectedLockVersion,
      title,
      description: description ?? null,
      dueDate: dueDate ?? null,
      priority,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "update_task",
          resourceType: "task",
          resourceId: taskId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidateTaskPaths(condominiumId);

    return {
      ok: true,
      message: outcome.message,
      taskId: outcome.taskId ?? taskId,
      status: outcome.status,
      lockVersion: outcome.lockVersion,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("tasks.update_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "TASK_UPDATE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível atualizar a tarefa agora. Tente novamente em instantes.",
    };
  }
}

export async function updateTaskStatusAction(formData: FormData): Promise<TaskActionState> {
  const parsed = updateTaskStatusSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    taskId: getFormString(formData, "taskId"),
    expectedLockVersion: getFormString(formData, "expectedLockVersion"),
    status: getFormString(formData, "status"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, taskId, expectedLockVersion, status } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "update_task_status",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await updateTaskStatus(auth.supabase, {
      condominiumId,
      taskId,
      expectedLockVersion,
      status,
    });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "update_task_status",
          resourceType: "task",
          resourceId: taskId,
        });
      }

      return {
        ok: false,
        formError: outcome.message,
        conflict: outcome.code === "CONFLICT",
        currentLockVersion: outcome.currentLockVersion,
      };
    }

    revalidateTaskPaths(condominiumId);

    return {
      ok: true,
      message: outcome.message,
      taskId: outcome.taskId ?? taskId,
      status: outcome.status,
      lockVersion: outcome.lockVersion,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("tasks.status_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "TASK_STATUS_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível atualizar o status da tarefa agora. Tente novamente.",
    };
  }
}

export async function deleteTaskAction(formData: FormData): Promise<TaskActionState> {
  const parsed = taskActionIdsSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    taskId: getFormString(formData, "taskId"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const auth = await getActionAuthContext();

  if (!auth.ok) {
    return toActionError(auth.error);
  }

  const organizationId = auth.context.organization.id;
  const userId = auth.context.user.id;
  const { condominiumId, taskId } = parsed.data;

  try {
    const condominium = await getCondominiumForOrganization(
      auth.supabase,
      organizationId,
      condominiumId,
    );

    if (!condominium) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "delete_task",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const outcome = await deleteTask(auth.supabase, { taskId, condominiumId });

    if (!outcome.ok) {
      if (outcome.code === "NOT_FOUND") {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "delete_task",
          resourceType: "task",
          resourceId: taskId,
        });
      }

      return { ok: false, formError: outcome.message };
    }

    revalidateTaskPaths(condominiumId);

    return { ok: true, message: outcome.message };
  } catch (error) {
    if (error instanceof AppError) {
      return toActionError(error);
    }

    logger.error("tasks.delete_action_failed", {
      userId,
      organizationId,
      condominiumId,
      errorCode: "TASK_DELETE_FAILED",
      ...describeError(error),
    });
    return {
      ok: false,
      formError: "Não foi possível excluir a tarefa agora. Tente novamente em instantes.",
    };
  }
}

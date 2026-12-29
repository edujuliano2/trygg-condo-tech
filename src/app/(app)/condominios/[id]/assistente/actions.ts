"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { AppError, toActionState, toAppError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import {
  askAssistantQuestionSchema,
  assistantConversationSchema,
} from "@/lib/validation/assistant";
import { fieldErrorsFromZod, getFormString } from "@/lib/validation/helpers";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getActionAuthContext } from "@/server/auth/get-auth-context";
import {
  askAssistantQuestion,
  deleteConversationRecord,
  getConversationForUser,
} from "@/server/assistant/service";
import type {
  ActionErrorState,
  AskAssistantQuestionResult,
  DeleteConversationResult,
} from "@/server/assistant/types";
import { getCondominiumForOrganization } from "@/server/documents/service";

function toActionError(error: AppError): ActionErrorState {
  return { ...toActionState(error), ok: false };
}

function captureAssistantException(error: unknown, errorCode: string, operation: string) {
  try {
    Sentry.captureException(error, {
      tags: { feature: "assistant", errorCode, operation },
    });
  } catch {
    // Sentry indisponível não altera o fluxo.
  }
}

async function auditAccessDenied(params: {
  actorUserId: string;
  organizationId: string;
  operation: string;
  resourceType: "condominium" | "conversation";
  resourceId: string;
}) {
  logger.warn("security.access_denied", {
    userId: params.actorUserId,
    organizationId: params.organizationId,
    action: params.operation,
    errorCode: "NOT_FOUND",
  });

  await writeAuditLog({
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

export async function askAssistantQuestionAction(
  formData: FormData,
): Promise<AskAssistantQuestionResult> {
  const conversationIdRaw = getFormString(formData, "conversationId").trim();
  const parsed = askAssistantQuestionSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    conversationId: conversationIdRaw ? conversationIdRaw : undefined,
    question: getFormString(formData, "question"),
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
  const { condominiumId, conversationId, question } = parsed.data;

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
        operation: "ask_assistant",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    if (conversationId) {
      const conversation = await getConversationForUser(
        auth.supabase,
        condominiumId,
        conversationId,
      );

      if (!conversation) {
        await auditAccessDenied({
          actorUserId: userId,
          organizationId,
          operation: "ask_assistant",
          resourceType: "conversation",
          resourceId: conversationId,
        });
        return toActionError(new AppError("CONVERSATION_NOT_FOUND"));
      }
    }

    const result = await askAssistantQuestion({
      supabase: auth.supabase,
      userId,
      organizationId,
      condominiumId,
      conversationId,
      question,
    });

    revalidatePath(`/condominios/${condominiumId}/assistente`);

    return {
      ok: true,
      conversationId: result.conversationId,
      questionMessage: result.questionMessage,
      answerMessage: result.answerMessage,
    };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("assistant.ask_failed", {
        userId,
        organizationId,
        condominiumId,
        conversationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureAssistantException(error, appError.code, "ask_question");
    }

    return toActionError(appError);
  }
}

export async function deleteConversationAction(
  formData: FormData,
): Promise<DeleteConversationResult> {
  const parsed = assistantConversationSchema.safeParse({
    condominiumId: getFormString(formData, "condominiumId"),
    conversationId: getFormString(formData, "conversationId"),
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
  const { condominiumId, conversationId } = parsed.data;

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
        operation: "delete_conversation",
        resourceType: "condominium",
        resourceId: condominiumId,
      });
      return toActionError(new AppError("NOT_FOUND"));
    }

    const conversation = await getConversationForUser(auth.supabase, condominiumId, conversationId);

    if (!conversation) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "delete_conversation",
        resourceType: "conversation",
        resourceId: conversationId,
      });
      return toActionError(new AppError("CONVERSATION_NOT_FOUND"));
    }

    const deleted = await deleteConversationRecord(auth.supabase, condominiumId, conversationId);

    if (!deleted) {
      await auditAccessDenied({
        actorUserId: userId,
        organizationId,
        operation: "delete_conversation",
        resourceType: "conversation",
        resourceId: conversationId,
      });
      return toActionError(new AppError("CONVERSATION_NOT_FOUND"));
    }

    revalidatePath(`/condominios/${condominiumId}/assistente`);

    return { ok: true, message: "Conversa excluída com sucesso." };
  } catch (error) {
    const appError = toAppError(error);

    if (appError.code === "SERVICE_UNAVAILABLE" || appError.code === "UNKNOWN") {
      logger.error("assistant.delete_conversation_failed", {
        userId,
        organizationId,
        condominiumId,
        conversationId,
        errorCode: appError.code,
        ...describeError(error),
      });
      captureAssistantException(error, appError.code, "delete_conversation");
    }

    return toActionError(appError);
  }
}

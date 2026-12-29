import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Info } from "lucide-react";

import { AssistantAvailability } from "@/components/assistant/assistant-availability";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { ConversationHistory } from "@/components/assistant/conversation-history";
import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { ErrorState } from "@/components/shared/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAiConfig } from "@/lib/ai/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import {
  getAiUsageSummary,
  getCondominiumIndexingSummary,
  getConversationForUser,
  listConversationsForUser,
  listMessagesForConversation,
  toMessageView,
} from "@/server/assistant/service";
import type {
  AiUsageSummary,
  AssistantMessageView,
  CondominiumIndexingSummary,
  ConversationRow,
} from "@/server/assistant/types";
import { getCondominiumForOrganization } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Assistente de IA",
};

export const dynamic = "force-dynamic";

interface AssistantPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ conversa?: string | string[] }>;
}

export default async function AssistantPage({ params, searchParams }: AssistantPageProps) {
  const { id: rawId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawId}/assistente`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const rawConversa = Array.isArray(query.conversa) ? query.conversa[0] : query.conversa;
  const conversaResult = rawConversa ? documentUuidSchema.safeParse(rawConversa) : null;

  if (rawConversa && (!conversaResult || !conversaResult.success)) {
    notFound();
  }

  let condominium: { id: string; name: string } | null = null;
  let loadFailed = false;
  let conversations: ConversationRow[] = [];
  let selectedConversationId: string | null = null;
  let messages: AssistantMessageView[] = [];
  let indexingSummary: CondominiumIndexingSummary = {
    indexed: 0,
    pending: 0,
    indexing: 0,
    failed: 0,
    notIndexed: 0,
    total: 0,
  };
  let usage: AiUsageSummary | null = null;
  let conversationMissing = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominium = await getCondominiumForOrganization(
      supabase,
      context.organization.id,
      condominiumId,
    );

    if (condominium) {
      if (conversaResult?.success) {
        const conversation = await getConversationForUser(
          supabase,
          condominiumId,
          conversaResult.data,
        );

        if (!conversation) {
          conversationMissing = true;
        } else {
          selectedConversationId = conversation.id;
          const rows = await listMessagesForConversation(supabase, conversation.id);
          messages = rows.map(toMessageView);
        }
      }

      if (!conversationMissing) {
        conversations = await listConversationsForUser(supabase, condominiumId);
        indexingSummary = await getCondominiumIndexingSummary(supabase, condominiumId);
        const aiConfig = getAiConfig();
        usage = await getAiUsageSummary(supabase, condominiumId, {
          userLimitHour: aiConfig.userHourlyLimit,
          orgLimitMonth: aiConfig.orgMonthlyLimit,
        });
      }
    }
  } catch {
    loadFailed = true;
  }

  if (!loadFailed && !condominium) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        operation: "view_assistant",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  if (!loadFailed && conversationMissing && conversaResult?.success) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "conversation",
      resourceId: conversaResult.data,
      metadata: {
        operation: "view_conversation",
        attempted_resource_type: "conversation",
        attempted_resource_id: conversaResult.data,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  if (loadFailed || !condominium) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar o assistente"
          description="Ocorreu uma falha ao buscar as conversas agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}/assistente`}
          action={
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}`}>Voltar para o condomínio</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const aiConfigured = getAiConfig().configured;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="assistant"
        actions={
          <Button asChild variant="outline">
            <Link href={`/condominios/${condominiumId}/documentos`}>
              <FileText className="size-4" aria-hidden="true" />
              Documentos do condomínio
            </Link>
          </Button>
        }
      />

      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          As respostas são geradas por inteligência artificial (OpenAI) com base apenas nos
          documentos indexados deste condomínio e podem conter erros; confira sempre as fontes
          indicadas. Suas conversas são privadas e podem ser excluídas por você.
        </AlertDescription>
      </Alert>

      {!aiConfigured ? (
        <section className="flex max-w-2xl flex-col gap-3 rounded-lg border border-border bg-card p-6 shadow-sm">
          <h2 className="font-display text-lg font-semibold tracking-tight">
            Assistente indisponível neste ambiente
          </h2>
          <p className="text-sm text-muted-foreground">
            O serviço de inteligência artificial ainda não foi configurado pelo administrador.
          </p>
          <p className="text-sm text-muted-foreground">
            Enquanto isso, você pode continuar gerenciando os documentos do condomínio normalmente.
          </p>
          <div>
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}/documentos`}>Ver documentos</Link>
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
          <ConversationHistory
            condominiumId={condominiumId}
            conversations={conversations}
            selectedConversationId={selectedConversationId}
          />

          {indexingSummary.indexed > 0 ? (
            <AssistantPanel
              key={selectedConversationId ?? "new"}
              condominiumId={condominiumId}
              conversationId={selectedConversationId}
              initialMessages={messages}
              usage={usage}
            />
          ) : (
            <AssistantAvailability condominiumId={condominiumId} summary={indexingSummary} />
          )}
        </div>
      )}
    </main>
  );
}

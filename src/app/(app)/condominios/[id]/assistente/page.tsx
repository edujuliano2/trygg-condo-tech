import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AssistantChat } from "@/components/assistant/assistant-chat";
import { ConversationList } from "@/components/assistant/conversation-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAiConfig } from "@/lib/ai/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import {
  getAiUsageSummary,
  getConversationForUser,
  hasIndexedDocumentsForCondominium,
  listConversationsForUser,
  listMessagesForConversation,
  toMessageView,
} from "@/server/assistant/service";
import type {
  AiUsageSummary,
  AssistantMessageView,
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
  let hasIndexedDocuments = false;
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
        hasIndexedDocuments = await hasIndexedDocumentsForCondominium(supabase, condominiumId);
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
        <div className="flex flex-col gap-1">
          <Link
            href={`/condominios/${condominiumId}`}
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            ← Voltar para o condomínio
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Assistente de IA</h1>
        </div>

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Não foi possível carregar o assistente</CardTitle>
            <CardDescription>
              Ocorreu uma falha ao buscar as conversas agora. Nenhuma alteração foi realizada.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Tente novamente em instantes.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href={`/condominios/${condominiumId}/assistente`}>Tentar novamente</Link>
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  }

  const aiConfigured = getAiConfig().configured;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={`/condominios/${condominiumId}`}
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para o condomínio
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Assistente de IA</h1>
            <p className="text-sm text-muted-foreground">
              Perguntas sobre os documentos de{" "}
              <span className="font-medium text-foreground">{condominium.name}</span>.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href={`/condominios/${condominiumId}/documentos`}>Documentos do condomínio</Link>
          </Button>
        </div>
      </div>

      <Alert>
        <AlertDescription>
          As respostas são geradas por inteligência artificial (OpenAI) com base apenas nos
          documentos indexados deste condomínio e podem conter erros; confira sempre as fontes
          indicadas. Suas conversas são privadas e podem ser excluídas por você.
        </AlertDescription>
      </Alert>

      {!aiConfigured ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Assistente indisponível neste ambiente</CardTitle>
            <CardDescription>
              O serviço de inteligência artificial ainda não foi configurado pelo administrador.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>
              Enquanto isso, você pode continuar gerenciando os documentos do condomínio
              normalmente.
            </p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild variant="outline">
              <Link href={`/condominios/${condominiumId}/documentos`}>Ver documentos</Link>
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
          <ConversationList
            condominiumId={condominiumId}
            conversations={conversations}
            selectedConversationId={selectedConversationId}
          />

          {hasIndexedDocuments ? (
            <AssistantChat
              key={selectedConversationId ?? "new"}
              condominiumId={condominiumId}
              conversationId={selectedConversationId}
              initialMessages={messages}
              usage={usage}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>É necessário ter documentos indexados</CardTitle>
                <CardDescription>
                  Para fazer perguntas, envie documentos em PDF, DOCX ou TXT e aguarde a conclusão
                  da indexação.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <p>
                  Formatos como XLSX, PPTX, PNG e JPG continuam armazenados para download, mas não
                  são consultados pelo assistente.
                </p>
              </CardContent>
              <CardFooter className="mt-6">
                <Button asChild>
                  <Link href={`/condominios/${condominiumId}/documentos/novo`}>
                    Enviar documento
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}

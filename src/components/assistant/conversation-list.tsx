import Link from "next/link";

import { ConversationDeleteButton } from "@/components/assistant/conversation-delete-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ConversationRow } from "@/server/assistant/types";

interface ConversationListProps {
  condominiumId: string;
  conversations: ConversationRow[];
  selectedConversationId: string | null;
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function ConversationList({
  condominiumId,
  conversations,
  selectedConversationId,
}: ConversationListProps) {
  const baseHref = `/condominios/${condominiumId}/assistente`;

  return (
    <aside
      aria-label="Histórico de conversas"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm lg:sticky lg:top-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Suas conversas</h2>
        <Button asChild variant="outline" size="sm">
          <Link href={baseHref}>Nova conversa</Link>
        </Button>
      </div>

      {conversations.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Você ainda não fez perguntas neste condomínio. Suas conversas são privadas.
        </p>
      ) : (
        <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[calc(100vh-16rem)]">
          {conversations.map((conversation) => {
            const href = `${baseHref}?conversa=${conversation.id}`;
            const isSelected = conversation.id === selectedConversationId;

            return (
              <li
                key={conversation.id}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-2",
                  isSelected && "border-primary/40 bg-accent/60",
                )}
              >
                <Link
                  href={href}
                  aria-current={isSelected ? "page" : undefined}
                  className="line-clamp-2 rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {conversation.title}
                </Link>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(conversation.updated_at)}
                  </span>
                  <ConversationDeleteButton
                    condominiumId={condominiumId}
                    conversationId={conversation.id}
                    conversationTitle={conversation.title}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">
        As conversas são visíveis apenas para você e podem ser excluídas por você.
      </p>
    </aside>
  );
}

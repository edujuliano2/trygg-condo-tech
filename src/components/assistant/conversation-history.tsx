"use client";

import Link from "next/link";
import { useState } from "react";

import { ConversationDeleteButton } from "@/components/assistant/conversation-delete-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatDateTimePtBr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConversationRow } from "@/server/assistant/types";

interface ConversationHistoryProps {
  condominiumId: string;
  conversations: ConversationRow[];
  selectedConversationId: string | null;
}

interface ConversationItemsProps {
  condominiumId: string;
  conversations: ConversationRow[];
  selectedConversationId: string | null;
  onNavigate?: () => void;
}

function ConversationItems({
  condominiumId,
  conversations,
  selectedConversationId,
  onNavigate,
}: ConversationItemsProps) {
  const baseHref = `/condominios/${condominiumId}/assistente`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold tracking-tight">Suas conversas</h2>
        <Button asChild variant="outline" size="sm" className="h-11 sm:h-9">
          <Link href={baseHref} onClick={onNavigate}>
            Nova conversa
          </Link>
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
                  "flex flex-col gap-1 rounded-md border border-border p-2",
                  isSelected && "border-primary/40 bg-accent/60",
                )}
              >
                <Link
                  href={href}
                  aria-current={isSelected ? "page" : undefined}
                  onClick={onNavigate}
                  className="line-clamp-2 rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {conversation.title}
                </Link>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {formatDateTimePtBr(conversation.updated_at)}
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
    </div>
  );
}

/**
 * Histórico de conversas do usuário no condomínio: coluna lateral no desktop
 * e drawer (Sheet) no mobile.
 */
export function ConversationHistory({
  condominiumId,
  conversations,
  selectedConversationId,
}: ConversationHistoryProps) {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <>
      <div className="lg:hidden">
        <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9">
              Histórico de conversas
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-80 max-w-[90vw] gap-0 p-0">
            <SheetHeader className="border-b border-border px-4 py-4">
              <SheetTitle>Histórico de conversas</SheetTitle>
              <SheetDescription>
                Conversas privadas neste condomínio. Escolha uma para continuar ou inicie uma nova.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto p-4">
              <ConversationItems
                condominiumId={condominiumId}
                conversations={conversations}
                selectedConversationId={selectedConversationId}
                onNavigate={() => setHistoryOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <aside
        aria-label="Histórico de conversas"
        className="hidden flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm lg:sticky lg:top-24 lg:flex"
      >
        <ConversationItems
          condominiumId={condominiumId}
          conversations={conversations}
          selectedConversationId={selectedConversationId}
        />
      </aside>
    </>
  );
}

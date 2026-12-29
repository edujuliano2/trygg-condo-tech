"use client";

import { MessageSquareText } from "lucide-react";

interface SuggestedActionProps {
  question: string;
  onSelect: (question: string) => void;
  disabled?: boolean;
}

/**
 * Sugestão de pergunta clicável exibida no estado inicial do assistente.
 */
export function SuggestedAction({ question, onSelect, disabled }: SuggestedActionProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(question)}
      disabled={disabled}
      className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      data-slot="suggested-action"
    >
      <MessageSquareText className="size-3.5 shrink-0 text-copper" aria-hidden="true" />
      <span className="truncate">{question}</span>
    </button>
  );
}

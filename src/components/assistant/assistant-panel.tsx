"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Send, Sparkles } from "lucide-react";

import { askAssistantQuestionAction } from "@/app/(app)/condominios/[id]/assistente/actions";
import { ChatMessage } from "@/components/assistant/chat-message";
import { SuggestedAction } from "@/components/assistant/suggested-action";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ASSISTANT_MAX_QUESTION_CHARS } from "@/lib/assistant/constants";
import type { AiUsageSummary, AssistantMessageView } from "@/server/assistant/types";

interface AssistantPanelProps {
  condominiumId: string;
  conversationId: string | null;
  initialMessages: AssistantMessageView[];
  usage: AiUsageSummary | null;
}

const SUGGESTED_QUESTIONS = [
  "Qual o horário de funcionamento da portaria?",
  "Quais são as regras de mudança?",
  "Como solicitar reserva de área comum?",
] as const;

export function AssistantPanel({
  condominiumId,
  conversationId,
  initialMessages,
  usage,
}: AssistantPanelProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<AssistantMessageView[]>(initialMessages);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(conversationId);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const trimmedQuestion = question.trim();
  const limitReached = Boolean(
    usage &&
    (usage.userUsedHour >= usage.userLimitHour || usage.orgUsedMonth >= usage.orgLimitMonth),
  );
  const canSubmit = !isSending && !limitReached && trimmedQuestion.length > 0;

  function handleSelectSuggestion(suggestion: string) {
    setQuestion(suggestion);
    setError(null);
    window.requestAnimationFrame(() => {
      document.getElementById("assistant-question")?.focus();
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSending) {
      return;
    }

    if (limitReached) {
      setError(
        "Você atingiu o limite de perguntas do assistente. Aguarde a renovação do limite para continuar.",
      );
      return;
    }

    if (trimmedQuestion.length === 0) {
      setError("Digite sua pergunta.");
      return;
    }

    if (trimmedQuestion.length > ASSISTANT_MAX_QUESTION_CHARS) {
      setError(
        `A pergunta deve ter no máximo ${ASSISTANT_MAX_QUESTION_CHARS.toLocaleString("pt-BR")} caracteres.`,
      );
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      if (activeConversationId) {
        formData.set("conversationId", activeConversationId);
      }
      formData.set("question", trimmedQuestion);

      const result = await askAssistantQuestionAction(formData);

      if (!result.ok) {
        const fieldMessage = result.fieldErrors?.question?.[0];
        setError(
          fieldMessage ??
            result.formError ??
            "Não foi possível obter a resposta agora. Tente novamente em instantes.",
        );
        return;
      }

      setActiveConversationId(result.conversationId);
      setMessages((current) => [...current, result.questionMessage, result.answerMessage]);
      setQuestion("");
      router.refresh();
      window.setTimeout(() => {
        endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
      }, 0);
    } catch {
      setError("Não foi possível obter a resposta agora. Tente novamente em instantes.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section
      aria-label="Conversa com o assistente"
      className="flex min-h-[480px] flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6"
      data-slot="assistant-panel"
    >
      {messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-4 py-4">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted text-copper">
            <Sparkles className="size-5" aria-hidden="true" />
          </div>
          <div className="flex max-w-xl flex-col gap-1.5">
            <p className="font-display text-lg font-semibold tracking-tight">
              Pergunte sobre os documentos deste condomínio
            </p>
            <p className="text-sm text-muted-foreground">
              Ex.: “Qual o horário de funcionamento da portaria?” ou “Quais são as regras de
              mudança?”. As respostas são geradas por IA com base apenas nos documentos indexados e
              podem conter erros — confira sempre as fontes indicadas.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Sugestões de pergunta
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((suggestion) => (
                <SuggestedAction
                  key={suggestion}
                  question={suggestion}
                  onSelect={handleSelectSuggestion}
                  disabled={isSending || limitReached}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <ol
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label="Mensagens da conversa"
          className="flex flex-col gap-4"
        >
          {messages.map((message) => (
            <ChatMessage key={message.id} condominiumId={condominiumId} message={message} />
          ))}
        </ol>
      )}

      <div ref={endRef} />

      {isSending ? (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Gerando resposta…
        </p>
      ) : null}

      {limitReached ? (
        <Alert variant="warning">
          <AlertDescription>
            Limite de perguntas atingido neste período. Aguarde a renovação do limite para enviar
            novas perguntas.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error} Sua pergunta foi mantida no campo abaixo.</AlertDescription>
        </Alert>
      ) : null}

      <form
        noValidate
        onSubmit={handleSubmit}
        className="mt-auto flex flex-col gap-2 border-t border-border pt-4"
        aria-busy={isSending}
      >
        <Label htmlFor="assistant-question">Pergunta</Label>
        <VoiceInput
          id="assistant-question"
          name="question"
          value={question}
          onChange={setQuestion}
          rows={3}
          maxLength={ASSISTANT_MAX_QUESTION_CHARS}
          condominiumId={condominiumId}
          label="pergunta do assistente"
          placeholder="Ex.: Qual o horário de funcionamento da portaria?"
          disabled={isSending}
          aria-required
          aria-invalid={Boolean(error) || undefined}
          aria-describedby="assistant-question-hint assistant-question-count"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="assistant-question-hint" className="text-xs text-muted-foreground">
            As respostas usam apenas os documentos indexados deste condomínio. Confira as fontes.
          </p>
          <p id="assistant-question-count" className="text-xs text-muted-foreground">
            {question.length}/{ASSISTANT_MAX_QUESTION_CHARS}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {usage
              ? `Perguntas: ${usage.userUsedHour}/${usage.userLimitHour} nesta hora · ${usage.orgUsedMonth}/${usage.orgLimitMonth} neste mês`
              : null}
          </p>
          <Button type="submit" disabled={!canSubmit}>
            <Send className="size-4" aria-hidden="true" />
            {isSending
              ? "Enviando..."
              : error && trimmedQuestion.length > 0
                ? "Tentar novamente"
                : "Enviar pergunta"}
          </Button>
        </div>
      </form>
    </section>
  );
}

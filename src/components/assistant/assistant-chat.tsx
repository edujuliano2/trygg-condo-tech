"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { askAssistantQuestionAction } from "@/app/(app)/condominios/[id]/assistente/actions";
import { CitationList } from "@/components/assistant/citation-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ASSISTANT_MAX_QUESTION_CHARS } from "@/lib/assistant/constants";
import { cn } from "@/lib/utils";
import type { AiUsageSummary, AssistantMessageView } from "@/server/assistant/types";

interface AssistantChatProps {
  condominiumId: string;
  conversationId: string | null;
  initialMessages: AssistantMessageView[];
  usage: AiUsageSummary | null;
}

export function AssistantChat({
  condominiumId,
  conversationId,
  initialMessages,
  usage,
}: AssistantChatProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<AssistantMessageView[]>(initialMessages);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(conversationId);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const trimmedQuestion = question.trim();
  const canSubmit = !isSending && trimmedQuestion.length > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSending) {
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
      className="flex min-h-[420px] flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm"
    >
      {messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-2 py-6 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">
            Pergunte sobre os documentos deste condomínio
          </p>
          <p>
            Ex.: “Qual o horário de funcionamento da portaria?” ou “Quais são as regras de
            mudança?”. As respostas são geradas por IA com base apenas nos documentos indexados e
            podem conter erros — confira sempre as fontes indicadas.
          </p>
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
            <li
              key={message.id}
              className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <article
                className={cn(
                  "max-w-[92%] rounded-xl border px-4 py-3 text-sm sm:max-w-[85%]",
                  message.role === "user"
                    ? "border-primary/20 bg-primary text-primary-foreground"
                    : "bg-muted/40",
                )}
              >
                <p className="mb-1 text-xs font-medium tracking-wide uppercase opacity-80">
                  {message.role === "user" ? "Você" : "Assistente (IA)"}
                </p>
                <p className="break-words whitespace-pre-line">{message.content}</p>
                {message.role === "assistant" ? (
                  <CitationList condominiumId={condominiumId} citations={message.citations} />
                ) : null}
              </article>
            </li>
          ))}
        </ol>
      )}

      <div ref={endRef} />

      {isSending ? (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Gerando resposta…
        </p>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error} Sua pergunta foi mantida no campo abaixo.</AlertDescription>
        </Alert>
      ) : null}

      <form
        noValidate
        onSubmit={handleSubmit}
        className="mt-auto flex flex-col gap-2 border-t pt-4"
        aria-busy={isSending}
      >
        <Label htmlFor="assistant-question">Pergunta</Label>
        <Textarea
          id="assistant-question"
          name="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          rows={3}
          maxLength={ASSISTANT_MAX_QUESTION_CHARS}
          placeholder="Ex.: Qual o horário de funcionamento da portaria?"
          disabled={isSending}
          aria-required="true"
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

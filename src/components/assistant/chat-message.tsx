import { SourceCitation } from "@/components/assistant/source-citation";
import { cn } from "@/lib/utils";
import type { AssistantMessageView } from "@/server/assistant/types";

interface ChatMessageProps {
  condominiumId: string;
  message: AssistantMessageView;
}

/**
 * Bolha de mensagem do usuário ou da IA, com fontes citadas e aviso quando
 * não há trechos de documento citados.
 */
export function ChatMessage({ condominiumId, message }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <li className={cn("flex", isUser ? "justify-end" : "justify-start")} data-slot="chat-message">
      <article
        className={cn(
          "max-w-[92%] rounded-lg border px-4 py-3 text-sm shadow-xs sm:max-w-[85%]",
          isUser
            ? "border-primary/20 bg-primary text-primary-foreground"
            : "border-border bg-muted/40 text-foreground",
        )}
      >
        <p className="mb-1 text-xs font-medium tracking-wide uppercase opacity-80">
          {isUser ? "Você" : "Assistente (IA)"}
        </p>
        <p className="break-words whitespace-pre-line">{message.content}</p>
        {!isUser ? (
          message.citations.length > 0 ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Fontes
              </p>
              <ol className="flex flex-col gap-2">
                {message.citations.map((citation) => (
                  <SourceCitation
                    key={`${citation.index}-${citation.document_id}-${citation.chunk_index}`}
                    condominiumId={condominiumId}
                    citation={citation}
                  />
                ))}
              </ol>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Nenhum trecho de documento foi citado nesta resposta.
            </p>
          )
        ) : null}
      </article>
    </li>
  );
}

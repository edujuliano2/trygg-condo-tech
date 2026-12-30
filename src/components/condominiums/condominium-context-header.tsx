import Link from "next/link";

import { cn } from "@/lib/utils";

type CondominiumSection =
  "overview" | "documents" | "announcements" | "minutes" | "tasks" | "assistant";

interface CondominiumContextHeaderProps {
  condominiumId: string;
  condominiumName: string;
  active: CondominiumSection;
  actions?: React.ReactNode;
}

const TABS: Array<{ key: CondominiumSection; label: string; path: string }> = [
  { key: "overview", label: "Visão geral", path: "" },
  { key: "documents", label: "Documentos", path: "/documentos" },
  { key: "announcements", label: "Comunicados", path: "/comunicados" },
  { key: "minutes", label: "Atas e reuniões", path: "/atas" },
  { key: "tasks", label: "Tarefas", path: "/tarefas" },
  { key: "assistant", label: "Assistente IA", path: "/assistente" },
];

/**
 * Cabeçalho de contexto do condomínio com navegação contextual acessível
 * (Visão geral · Documentos · Assistente IA) exibida nas rotas do condomínio.
 */
export function CondominiumContextHeader({
  condominiumId,
  condominiumName,
  active,
  actions,
}: CondominiumContextHeaderProps) {
  const baseHref = `/condominios/${condominiumId}`;

  return (
    <header className="flex flex-col gap-4" data-slot="condominium-context-header">
      <div className="flex flex-col gap-1">
        <Link
          href="/condominios"
          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Voltar para condomínios
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Condomínio
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight break-words sm:text-3xl">
              {condominiumName}
            </h1>
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      </div>

      <nav aria-label="Navegação do condomínio">
        <ul className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {TABS.map((tab) => {
            const href = `${baseHref}${tab.path}`;
            const isActive = tab.key === active;

            return (
              <li key={tab.key}>
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex h-11 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:h-9",
                    isActive
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}

import Link from "next/link";
import { Building2, CheckCircle2, FileSearch, Lock, ShieldCheck, Sparkles } from "lucide-react";

import { BrandMark } from "@/components/brand/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

const FEATURES = [
  {
    icon: Building2,
    title: "Condomínios organizados",
    description:
      "Cadastre e gerencie os condomínios da sua organização com dados isolados e seguros.",
  },
  {
    icon: FileSearch,
    title: "Documentos pesquisáveis",
    description:
      "Envie PDF, DOCX, XLSX, PPTX, TXT e imagens. Documentos compatíveis são indexados automaticamente.",
  },
  {
    icon: Sparkles,
    title: "Assistente de IA com fontes",
    description:
      "Faça perguntas em linguagem natural e receba respostas baseadas apenas nos documentos do condomínio, com citações.",
  },
] as const;

const HIGHLIGHTS = [
  "Isolamento multi-tenant por organização e condomínio",
  "Controle de acesso com Row Level Security (RLS)",
  "Histórico de conversas privado por usuário",
  "Auditoria de ações sensíveis e limites de uso de IA",
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <Link
            href="/"
            aria-label={BRAND.productName}
            className="min-w-0 rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="sm:hidden">
              <BrandMark variant="compact" size="sm" />
            </span>
            <span className="hidden sm:inline-flex">
              <BrandMark size="sm" />
            </span>
          </Link>
          <nav aria-label="Acessar conta" className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm" className="h-11 px-3 sm:h-9 sm:px-3">
              <Link href="/login">Entrar</Link>
            </Button>
            <Button asChild size="sm" className="h-11 px-3 sm:h-9 sm:px-3">
              <Link href="/cadastro">Criar conta</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-20">
          <div className="flex flex-col items-start gap-6">
            <Badge variant="copper">Gestão documental com inteligência artificial</Badge>
            <div className="flex flex-col gap-4">
              <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight sm:text-4xl lg:text-5xl">
                {BRAND.productName}: controle e inteligência para síndicos profissionais.
              </h1>
              <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
                {BRAND.description} Centralize documentos, encontre respostas com base nas fontes
                corretas e mantenha cada condomínio organizado em um ambiente seguro.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/cadastro">Criar conta gratuitamente</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">Já tenho conta</Link>
              </Button>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              {HIGHLIGHTS.slice(0, 2).map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2
                    className="size-4 shrink-0 text-success-strong"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-border bg-card p-5 shadow-md sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col leading-tight">
                  <span className="font-display text-sm font-semibold">Ambiente seguro</span>
                  <span className="text-xs text-muted-foreground">{BRAND.companyName}</span>
                </div>
              </div>
              <Badge variant="success">Multi-tenant</Badge>
            </div>

            <div className="flex flex-col gap-3 pt-4">
              <div className="rounded-md border border-border bg-muted/40 p-3">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Governança documental
                </p>
                <p className="mt-1 text-sm">
                  Documentos por condomínio com estados de indexação visíveis e pesquisa rápida.
                </p>
              </div>
              <div className="rounded-md border border-border bg-card p-3">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Assistente de IA
                </p>
                <p className="mt-1 text-sm">
                  Perguntas respondidas com citações de página e trecho, sem misturar informações
                  entre condomínios.
                </p>
              </div>
              <div className="flex items-start gap-2 rounded-md border border-copper/30 bg-copper/10 p-3">
                <Lock className="mt-0.5 size-4 shrink-0 text-copper-strong" aria-hidden="true" />
                <p className="text-xs text-copper-strong">
                  Acesso protegido por autenticação, permissões por organização e políticas de
                  segurança no banco de dados.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="recursos-title" className="border-t border-border bg-card/60">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <h2
                id="recursos-title"
                className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                Feito para a rotina de quem administra condomínios
              </h2>
              <p className="text-muted-foreground">
                Menos tempo procurando arquivos e mais clareza para decidir com base na documentação
                do condomínio.
              </p>
            </div>

            <ul className="grid gap-4 md:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;

                return (
                  <li
                    key={feature.title}
                    className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-sm"
                  >
                    <span className="flex size-10 items-center justify-center rounded-full bg-muted text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-lg font-semibold tracking-tight">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-muted-foreground">{feature.description}</p>
                  </li>
                );
              })}
            </ul>

            <ul className="grid gap-2 sm:grid-cols-2">
              {HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2
                    className="size-4 shrink-0 text-success-strong"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col items-start gap-4 rounded-lg bg-primary p-8 text-primary-foreground sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div className="flex max-w-xl flex-col gap-2">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Comece a organizar seus condomínios hoje
              </h2>
              <p className="text-sm text-primary-foreground/80">
                Crie sua conta, cadastre seus condomínios e envie os primeiros documentos.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="secondary">
                <Link href="/cadastro">Criar conta</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10"
              >
                <Link href="/login">Entrar</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            {BRAND.companyName} — {BRAND.tagline}
          </p>
          <p>{BRAND.productName}</p>
        </div>
      </footer>
    </div>
  );
}

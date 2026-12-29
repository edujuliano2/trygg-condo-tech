import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { BrandMark } from "@/components/brand/brand-mark";
import { BRAND } from "@/lib/brand";

const BENEFITS = [
  "Documentos organizados, indexados e pesquisáveis por condomínio.",
  "Assistente de IA que responde com base apenas nos seus documentos, com fontes.",
  "Isolamento multi-tenant, auditoria e segurança desde a fundação.",
];

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <Link
          href="/"
          className="w-fit rounded-md focus-visible:ring-[3px] focus-visible:ring-copper/60 focus-visible:outline-none"
        >
          <BrandMark tone="inverse" size="md" />
        </Link>
        <div className="flex max-w-md flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="font-display text-3xl leading-tight font-semibold tracking-tight">
              Gestão documental e inteligência para síndicos profissionais.
            </p>
            <p className="text-sm text-primary-foreground/80">{BRAND.tagline}</p>
          </div>
          <ul className="flex flex-col gap-3 text-sm">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-copper" aria-hidden="true" />
                <span className="text-primary-foreground/90">{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-primary-foreground/70">{BRAND.companyName}</p>
      </aside>

      <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-10">
        <Link
          href="/"
          className="rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
        >
          <BrandMark size="md" />
        </Link>
        <div className="w-full max-w-md">{children}</div>
        <p className="text-center text-xs text-muted-foreground lg:hidden">{BRAND.companyName}</p>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { CondominiumForm } from "@/components/condominiums/condominium-form";
import { PageHeader } from "@/components/shared/page-header";
import { getAuthContext } from "@/server/auth/get-auth-context";

export const metadata: Metadata = {
  title: "Novo condomínio",
};

export const dynamic = "force-dynamic";

export default async function NewCondominiumPage() {
  await getAuthContext("/condominios/novo");

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/condominios"
          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Voltar para condomínios
        </Link>
      </div>

      <PageHeader
        title="Novo condomínio"
        description="Cadastre um condomínio vinculado à sua organização."
      />

      <div className="max-w-2xl">
        <CondominiumForm mode="create" />
      </div>
    </main>
  );
}

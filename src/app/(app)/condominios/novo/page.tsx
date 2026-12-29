import type { Metadata } from "next";
import Link from "next/link";

import { CondominiumForm } from "@/components/condominiums/condominium-form";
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
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para condomínios
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Novo condomínio</h1>
        <p className="text-sm text-muted-foreground">
          Cadastre um condomínio vinculado à sua organização.
        </p>
      </div>

      <div className="max-w-2xl">
        <CondominiumForm mode="create" />
      </div>
    </main>
  );
}

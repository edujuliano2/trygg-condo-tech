import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";

import { CondominiumSearchList } from "@/components/condominiums/condominium-search-list";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { listCondominiums, type CondominiumListItem } from "@/server/condominiums/service";

export const metadata: Metadata = {
  title: "Condomínios",
};

export const dynamic = "force-dynamic";

export default async function CondominiumsPage() {
  const context = await getAuthContext("/condominios");

  let condominiums: CondominiumListItem[] = [];
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominiums = await listCondominiums(supabase, context.organization.id);
  } catch {
    loadFailed = true;
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Condomínios"
        description={
          <>
            Condomínios da organização{" "}
            <span className="font-medium text-foreground">{context.organization.name}</span>.
          </>
        }
        actions={
          <Button asChild>
            <Link href="/condominios/novo">
              <Plus className="size-4" aria-hidden="true" />
              Novo condomínio
            </Link>
          </Button>
        }
      />

      {loadFailed ? (
        <ErrorState
          title="Não foi possível carregar os condomínios"
          description="Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada."
          retryHref="/condominios"
        />
      ) : condominiums.length === 0 ? (
        <EmptyState
          icon={<Building2 />}
          title="Nenhum condomínio cadastrado"
          description="Comece cadastrando o primeiro condomínio da sua organização para organizar documentos e usar o assistente."
          action={
            <Button asChild>
              <Link href="/condominios/novo">Cadastrar condomínio</Link>
            </Button>
          }
        />
      ) : (
        <CondominiumSearchList condominiums={condominiums} />
      )}
    </main>
  );
}

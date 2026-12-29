import Link from "next/link";
import { Building2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export default function CondominiumNotFound() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Condomínio não encontrado"
        description="O condomínio informado não está disponível para a sua conta."
      />

      <EmptyState
        icon={<Building2 />}
        title="Condomínio não encontrado"
        description="O endereço acessado não existe ou você não tem permissão para visualizá-lo. Volte para a lista de condomínios da sua organização."
        action={
          <Button asChild variant="outline">
            <Link href="/condominios">Voltar para condomínios</Link>
          </Button>
        }
      />
    </main>
  );
}

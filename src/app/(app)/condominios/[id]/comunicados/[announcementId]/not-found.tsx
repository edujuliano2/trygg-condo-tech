import Link from "next/link";
import { Megaphone } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export default function AnnouncementNotFound() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Comunicado não encontrado"
        description="O comunicado informado não está disponível para a sua conta."
      />
      <EmptyState
        icon={<Megaphone />}
        title="Comunicado não encontrado"
        description="O endereço acessado não existe ou você não tem permissão para visualizá-lo."
        action={
          <Button asChild variant="outline">
            <Link href="/condominios">Voltar para condomínios</Link>
          </Button>
        }
      />
    </main>
  );
}

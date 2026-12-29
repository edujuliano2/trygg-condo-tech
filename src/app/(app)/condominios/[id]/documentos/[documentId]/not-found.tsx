import Link from "next/link";
import { FileX2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export default function DocumentNotFound() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Documento não encontrado"
        description="O documento informado não está disponível para a sua conta."
      />

      <EmptyState
        icon={<FileX2 />}
        title="Documento não encontrado"
        description="O endereço acessado não existe ou você não tem permissão para visualizá-lo. Volte para a área de condomínios para continuar."
        action={
          <Button asChild variant="outline">
            <Link href="/condominios">Voltar para condomínios</Link>
          </Button>
        }
      />
    </main>
  );
}

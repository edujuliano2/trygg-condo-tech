import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, FilePlus2, ShieldCheck } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { CondominiumForm } from "@/components/condominiums/condominium-form";
import { DataList } from "@/components/shared/list-row";
import { ErrorState } from "@/components/shared/error-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { condominiumIdSchema } from "@/lib/validation/condominium";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumIndexingSummary } from "@/server/assistant/service";
import type { CondominiumIndexingSummary } from "@/server/assistant/types";
import { getCondominiumById, type CondominiumRow } from "@/server/condominiums/service";

export const metadata: Metadata = {
  title: "Detalhes do condomínio",
};

export const dynamic = "force-dynamic";

interface CondominiumDetailsPageProps {
  params: Promise<{ id: string }>;
}

const EMPTY_SUMMARY: CondominiumIndexingSummary = {
  indexed: 0,
  pending: 0,
  indexing: 0,
  failed: 0,
  notIndexed: 0,
  total: 0,
};

export default async function CondominiumDetailsPage({ params }: CondominiumDetailsPageProps) {
  const { id: rawId } = await params;
  const context = await getAuthContext(`/condominios/${rawId}`);

  const idResult = condominiumIdSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  let condominium: CondominiumRow | null = null;
  let summary: CondominiumIndexingSummary = EMPTY_SUMMARY;
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominium = await getCondominiumById(supabase, context.organization.id, condominiumId);

    if (condominium) {
      summary = await getCondominiumIndexingSummary(supabase, condominiumId);
    }
  } catch {
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <main className="flex flex-col gap-6">
        <ErrorState
          title="Não foi possível carregar o condomínio"
          description="Ocorreu uma falha ao buscar os dados agora. Nenhuma alteração foi realizada."
          retryHref={`/condominios/${condominiumId}`}
          action={
            <Button asChild variant="outline">
              <Link href="/condominios">Voltar para condomínios</Link>
            </Button>
          }
        />
      </main>
    );
  }

  if (!condominium) {
    // Não revela se o condomínio existe em outra organização (ER-05).
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        operation: "view_condominium",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });

    notFound();
  }

  const pendingAttention = summary.pending + summary.indexing + summary.failed;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominium.id}
        condominiumName={condominium.name}
        active="overview"
        actions={
          <Button asChild>
            <Link href={`/condominios/${condominium.id}/documentos/novo`}>
              <FilePlus2 className="size-4" aria-hidden="true" />
              Enviar documento
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Documentos"
          value={summary.total}
          icon={<FileText />}
          hint="Neste condomínio"
        />
        <StatCard
          label="Indexados"
          value={summary.indexed}
          icon={<ShieldCheck />}
          hint="Disponíveis para o assistente"
        />
        <StatCard
          label="Pendências"
          value={pendingAttention}
          icon={<FilePlus2 />}
          hint={
            pendingAttention > 0
              ? `${summary.pending + summary.indexing} em indexação · ${summary.failed} com falha`
              : "Nenhuma pendência de indexação"
          }
        />
      </div>

      <SectionCard
        title="Informações do condomínio"
        description="Dados cadastrais atuais e vínculo com a organização."
      >
        <DataList
          items={[
            { label: "Nome", value: condominium.name },
            {
              label: "Endereço",
              value: condominium.address ?? (
                <span className="text-muted-foreground">Endereço não informado</span>
              ),
            },
            { label: "Organização", value: context.organization.name },
            {
              label: "Última atualização",
              value: formatDateTimePtBr(condominium.updated_at),
            },
          ]}
        />
      </SectionCard>

      <div className="max-w-2xl">
        <CondominiumForm
          mode="edit"
          condominium={{
            id: condominium.id,
            name: condominium.name,
            address: condominium.address,
          }}
        />
      </div>
    </main>
  );
}

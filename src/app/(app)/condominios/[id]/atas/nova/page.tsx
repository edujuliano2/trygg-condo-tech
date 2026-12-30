import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { MinuteForm } from "@/components/minutes/minute-form";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAiConfig, getMinuteAiConfig } from "@/lib/ai/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { getMinuteUsageSummary } from "@/server/minutes/service";

export const metadata: Metadata = {
  title: "Nova ata",
};

export const dynamic = "force-dynamic";

interface NewMinutePageProps {
  params: Promise<{ id: string }>;
}

export default async function NewMinutePage({ params }: NewMinutePageProps) {
  const { id: rawId } = await params;
  const context = await getAuthContext(`/condominios/${rawId}/atas/nova`);

  const idResult = documentUuidSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  const supabase = await createSupabaseServerClient();
  const condominium = await getCondominiumForOrganization(
    supabase,
    context.organization.id,
    condominiumId,
  );

  if (!condominium) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        operation: "view_minute_new",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const aiConfigured = getAiConfig().configured;
  const limits = getMinuteAiConfig();
  const usage = await getMinuteUsageSummary(supabase, condominiumId, {
    userHourlyLimit: limits.userHourlyLimit,
    orgMonthlyLimit: limits.orgMonthlyLimit,
  });

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="minutes"
      />

      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Nova ata</h2>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Informe os dados da reunião ou assembleia. A IA gerará um documento estruturado como
          rascunho a partir exclusivamente das informações fornecidas, para sua revisão e aprovação
          explícita.
        </p>
      </div>

      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          Transparência de IA e privacidade: o rascunho é gerado por inteligência artificial
          (OpenAI) usando somente as informações fornecidas por você — a IA não consulta documentos
          do condomínio. Ela não inventa participantes, votações, quórum ou decisões, não aprova e
          não publica a ata. Revise o texto e as lacunas antes de aprovar. Não inclua dados pessoais
          sensíveis desnecessários; o conteúdo da ata não é gravado em logs de auditoria.
        </AlertDescription>
      </Alert>

      {!aiConfigured ? (
        <Alert variant="warning">
          <AlertDescription>
            O gerador de atas por IA não está configurado neste ambiente. Você ainda pode gerenciar
            as tarefas e demais informações do condomínio.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="max-w-3xl">
          <SectionCard
            title="Dados da reunião"
            description="Tipo de reunião, data obrigatória, hora/local opcionais, participantes, pautas ordenadas, deliberações e notas, conforme os limites exibidos."
          >
            <MinuteForm condominiumId={condominiumId} usage={usage} />
          </SectionCard>
        </div>
      )}

      {!aiConfigured ? (
        <div>
          <Button asChild variant="outline">
            <Link href={`/condominios/${condominiumId}`}>Voltar ao condomínio</Link>
          </Button>
        </div>
      ) : null}
    </main>
  );
}

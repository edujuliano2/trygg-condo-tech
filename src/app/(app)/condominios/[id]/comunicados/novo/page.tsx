import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { AnnouncementRequestForm } from "@/components/announcements/announcement-request-form";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAiConfig, getAnnouncementAiConfig } from "@/lib/ai/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import {
  getAnnouncementUsageSummary,
  hasIndexedDocumentsForCondominium,
} from "@/server/announcements/service";
import { getCondominiumForOrganization } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Novo comunicado",
};

export const dynamic = "force-dynamic";

interface NewAnnouncementPageProps {
  params: Promise<{ id: string }>;
}

export default async function NewAnnouncementPage({ params }: NewAnnouncementPageProps) {
  const { id: rawId } = await params;
  const context = await getAuthContext(`/condominios/${rawId}/comunicados/novo`);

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
        operation: "view_announcement_new",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const aiConfigured = getAiConfig().configured;
  const limits = getAnnouncementAiConfig();
  const usage = await getAnnouncementUsageSummary(supabase, condominiumId, {
    userHourlyLimit: limits.userHourlyLimit,
    orgMonthlyLimit: limits.orgMonthlyLimit,
  });
  const hasIndexedDocuments = await hasIndexedDocumentsForCondominium(supabase, condominiumId);

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/condominios/${condominiumId}`}
          className="w-fit text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Voltar para o condomínio
        </Link>
        <PageHeader
          title="Novo comunicado"
          description={
            <>
              Descreva o comunicado para{" "}
              <span className="font-medium text-foreground">{condominium.name}</span>. O texto será
              gerado por IA como rascunho e precisará da sua revisão e aprovação explícita.
            </>
          }
        />
      </div>

      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          Transparência de IA e privacidade: o rascunho é gerado por inteligência artificial
          (OpenAI) com base na sua solicitação e, quando disponíveis, em documentos indexados deste
          condomínio. A IA não inventa dados, não aprova e não publica o comunicado; revise o texto
          e as fontes antes de aprovar. Não inclua dados pessoais sensíveis desnecessários; o
          conteúdo do comunicado não é gravado em logs de auditoria.
        </AlertDescription>
      </Alert>

      {!aiConfigured ? (
        <Alert variant="warning">
          <AlertDescription>
            O gerador de comunicados por IA não está configurado neste ambiente. Você ainda pode
            consultar comunicados existentes ou gerenciar os documentos do condomínio.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="max-w-3xl">
          <SectionCard
            title="Solicitação"
            description="Campo único em linguagem natural (até 2.000 caracteres). O assunto sugerido pela IA será confirmável e editável antes da aprovação."
          >
            <AnnouncementRequestForm
              condominiumId={condominiumId}
              hasIndexedDocuments={hasIndexedDocuments}
              usage={usage}
            />
          </SectionCard>
        </div>
      )}

      {!aiConfigured ? (
        <div>
          <Button asChild variant="outline">
            <Link href={`/condominios/${condominiumId}/documentos`}>Ver documentos</Link>
          </Button>
        </div>
      ) : null}
    </main>
  );
}

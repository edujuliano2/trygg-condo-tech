import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { AnnouncementEditor } from "@/components/announcements/announcement-editor";
import { AnnouncementGaps } from "@/components/announcements/announcement-gaps";
import { AnnouncementSources } from "@/components/announcements/announcement-sources";
import { AnnouncementStatusBadge } from "@/components/announcements/announcement-status-badge";
import { SensitiveThemeAlert } from "@/components/announcements/sensitive-theme-alert";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getAnnouncementAiConfig } from "@/lib/ai/config";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getAnnouncementDetail, getAnnouncementUsageSummary } from "@/server/announcements/service";
import { getCondominiumForOrganization } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Comunicado",
};

export const dynamic = "force-dynamic";

interface AnnouncementDetailsPageProps {
  params: Promise<{ id: string; announcementId: string }>;
}

export default async function AnnouncementDetailsPage({ params }: AnnouncementDetailsPageProps) {
  const { id: rawCondominiumId, announcementId: rawAnnouncementId } = await params;
  const context = await getAuthContext(
    `/condominios/${rawCondominiumId}/comunicados/${rawAnnouncementId}`,
  );

  const condominiumIdResult = documentUuidSchema.safeParse(rawCondominiumId);
  const announcementIdResult = documentUuidSchema.safeParse(rawAnnouncementId);

  if (!condominiumIdResult.success || !announcementIdResult.success) {
    notFound();
  }

  const condominiumId = condominiumIdResult.data;
  const announcementId = announcementIdResult.data;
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
        operation: "view_announcement",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const detail = await getAnnouncementDetail(supabase, condominiumId, announcementId);

  if (!detail) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "announcement",
      resourceId: announcementId,
      metadata: {
        operation: "view_announcement",
        attempted_resource_type: "announcement",
        attempted_resource_id: announcementId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { announcement, currentVersion } = detail;
  const limits = getAnnouncementAiConfig();
  const usage = await getAnnouncementUsageSummary(supabase, condominiumId, {
    userHourlyLimit: limits.userHourlyLimit,
    orgMonthlyLimit: limits.orgMonthlyLimit,
  });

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
          title={announcement.title}
          description={
            <>
              Comunicado de <span className="font-medium text-foreground">{condominium.name}</span>.
              Autor: {announcement.created_by_name} · Atualizado em{" "}
              {formatDateTimePtBr(announcement.updated_at)}
            </>
          }
          actions={<AnnouncementStatusBadge status={announcement.status} />}
        />
      </div>

      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          Transparência de IA e privacidade: o conteúdo foi gerado por inteligência artificial e/ou
          editado por você, com base apenas na solicitação e nos documentos indexados deste
          condomínio. A IA não inventa dados, não aprova e não publica comunicados. Revise as
          lacunas e as fontes antes de aprovar. Dados pessoais sensíveis devem ser incluídos apenas
          quando necessários; o conteúdo não é gravado em logs de auditoria.
        </AlertDescription>
      </Alert>

      <SensitiveThemeAlert flags={currentVersion.flags} />
      <AnnouncementGaps gaps={currentVersion.gaps} />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        <div className="flex flex-col gap-6">
          {announcement.status === "draft" ? (
            <SectionCard
              title="Editar rascunho"
              description="Salve as alterações antes de aprovar. Se outra pessoa alterar este comunicado, o sistema pedirá para recarregar antes de salvar."
            >
              <AnnouncementEditor
                key={`${announcement.id}-${announcement.lock_version}`}
                condominiumId={condominiumId}
                announcementId={announcementId}
                initialTitle={currentVersion.title}
                initialSubject={currentVersion.subject}
                initialBody={currentVersion.body}
                initialLockVersion={announcement.lock_version}
                solicitation={currentVersion.solicitation}
                usage={usage}
              />
            </SectionCard>
          ) : (
            <SectionCard
              title="Comunicado aprovado"
              description="Visualização do conteúdo aprovado. Para alterar, será criada uma nova versão em rascunho com nova aprovação."
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Assunto
                  </p>
                  <p className="text-sm font-medium">{currentVersion.subject}</p>
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="break-words whitespace-pre-line text-sm">{currentVersion.body}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Aprovado por {announcement.approved_by_name ?? "síndico"} em{" "}
                  {formatDateTimePtBr(announcement.approved_at)}.
                </p>
              </div>
            </SectionCard>
          )}

          {currentVersion.solicitation ? (
            <SectionCard
              title="Solicitação original"
              description="Texto usado para gerar esta versão (pode ser ajustado ao gerar uma nova versão)."
            >
              <p className="text-sm break-words whitespace-pre-line text-muted-foreground">
                {currentVersion.solicitation}
              </p>
            </SectionCard>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          {currentVersion.sources.length > 0 ? (
            <SectionCard
              title="Fontes"
              description="Documentos do condomínio usados como base para fatos citados."
            >
              <AnnouncementSources condominiumId={condominiumId} sources={currentVersion.sources} />
            </SectionCard>
          ) : (
            <SectionCard title="Fontes" description="Nenhuma fonte documental citada nesta versão.">
              <p className="text-sm text-muted-foreground">
                Esta versão foi gerada apenas com base na solicitação (ou sem trechos documentais
                citados). Confira o texto antes de aprovar.
              </p>
            </SectionCard>
          )}
        </div>
      </div>
    </main>
  );
}

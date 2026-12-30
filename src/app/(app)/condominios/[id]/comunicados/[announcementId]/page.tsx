import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { AnnouncementApprovedActions } from "@/components/announcements/announcement-approved-actions";
import { AnnouncementEditor } from "@/components/announcements/announcement-editor";
import { AnnouncementGaps } from "@/components/announcements/announcement-gaps";
import { AnnouncementSources } from "@/components/announcements/announcement-sources";
import { AnnouncementStatusBadge } from "@/components/announcements/announcement-status-badge";
import { AnnouncementVersionHistory } from "@/components/announcements/announcement-version-history";
import { SensitiveThemeAlert } from "@/components/announcements/sensitive-theme-alert";
import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAnnouncementAiConfig } from "@/lib/ai/config";
import { ANNOUNCEMENT_ORIGIN_LABELS } from "@/lib/announcements/constants";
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
  searchParams: Promise<{ versao?: string | string[] }>;
}

export default async function AnnouncementDetailsPage({
  params,
  searchParams,
}: AnnouncementDetailsPageProps) {
  const { id: rawCondominiumId, announcementId: rawAnnouncementId } = await params;
  const query = await searchParams;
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

  const { announcement, currentVersion, versions } = detail;
  const rawVersao = Array.isArray(query.versao) ? query.versao[0] : query.versao;
  let selectedVersion = currentVersion;

  if (rawVersao !== undefined) {
    const trimmed = rawVersao.trim();
    const versionNumber = /^\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : Number.NaN;
    const match = versions.find((version) => version.version_number === versionNumber);

    if (!Number.isFinite(versionNumber) || !match) {
      notFound();
    }

    selectedVersion = match;
  }

  const isViewingCurrent = selectedVersion.version_number === currentVersion.version_number;
  const limits = getAnnouncementAiConfig();
  const usage = await getAnnouncementUsageSummary(supabase, condominiumId, {
    userHourlyLimit: limits.userHourlyLimit,
    orgMonthlyLimit: limits.orgMonthlyLimit,
  });
  const baseHref = `/condominios/${condominiumId}/comunicados`;
  const copyText = `${currentVersion.title}\n\n${currentVersion.body}`;

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="announcements"
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Comunicado · Versão {selectedVersion.version_number}
            {isViewingCurrent ? " (atual)" : " (histórico)"}
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight break-words">
            {isViewingCurrent ? announcement.title : selectedVersion.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            Autor: {announcement.created_by_name} · Atualizado em{" "}
            {formatDateTimePtBr(announcement.updated_at)}
            {isViewingCurrent && announcement.status === "approved"
              ? ` · Aprovado por ${announcement.approved_by_name ?? "síndico"} em ${formatDateTimePtBr(announcement.approved_at)}`
              : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <AnnouncementStatusBadge status={announcement.status} />
          {isViewingCurrent ? (
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href={baseHref}>Voltar para comunicados</Link>
            </Button>
          ) : (
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href={`${baseHref}/${announcementId}`}>Voltar para versão atual</Link>
            </Button>
          )}
        </div>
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

      <SensitiveThemeAlert flags={selectedVersion.flags} />
      <AnnouncementGaps gaps={selectedVersion.gaps} />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        <div className="flex flex-col gap-6">
          {isViewingCurrent && announcement.status === "draft" ? (
            <SectionCard
              title="Editar rascunho"
              description="Salve as alterações, gere uma nova versão por IA ou aprove explicitamente o comunicado. Se outra pessoa alterar este comunicado, o sistema pedirá para recarregar antes de salvar."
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
          ) : isViewingCurrent && announcement.status === "approved" ? (
            <SectionCard
              title="Comunicado aprovado"
              description="Visualização do conteúdo aprovado. Para alterar, será criada uma nova versão em rascunho com nova aprovação."
            >
              <div className="flex flex-col gap-4">
                <AnnouncementApprovedActions
                  condominiumId={condominiumId}
                  announcementId={announcementId}
                  expectedLockVersion={announcement.lock_version}
                  announcementTitle={announcement.title}
                  copyText={copyText}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Assunto
                  </p>
                  <p className="text-sm font-medium">{currentVersion.subject}</p>
                  <AnnouncementStatusBadge status={currentVersion.status} />
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="break-words whitespace-pre-line text-sm">{currentVersion.body}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Aprovado por {announcement.approved_by_name ?? "síndico"} em{" "}
                  {formatDateTimePtBr(announcement.approved_at)} (versão{" "}
                  {announcement.approved_version}). A cópia e a impressão estão disponíveis apenas
                  para a versão aprovada atual.
                </p>
              </div>
            </SectionCard>
          ) : (
            <SectionCard
              title={`Versão ${selectedVersion.version_number} do comunicado`}
              description="Visualização histórica somente leitura. As versões anteriores são preservadas para consulta."
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <AnnouncementStatusBadge status={selectedVersion.status} />
                  <span>{ANNOUNCEMENT_ORIGIN_LABELS[selectedVersion.origin]}</span>
                  <span>· {selectedVersion.author_name}</span>
                  <span>· {formatDateTimePtBr(selectedVersion.created_at)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Assunto
                  </p>
                  <p className="text-sm font-medium">{selectedVersion.subject}</p>
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="break-words whitespace-pre-line text-sm">{selectedVersion.body}</p>
                </div>
                <div>
                  <Button asChild variant="outline">
                    <Link href={`${baseHref}/${announcementId}`}>Voltar para versão atual</Link>
                  </Button>
                </div>
              </div>
            </SectionCard>
          )}

          {selectedVersion.solicitation ? (
            <SectionCard
              title="Solicitação original"
              description="Texto usado para gerar esta versão (pode ser ajustado ao gerar uma nova versão)."
            >
              <p className="text-sm break-words whitespace-pre-line text-muted-foreground">
                {selectedVersion.solicitation}
              </p>
            </SectionCard>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <SectionCard
            title="Histórico de versões"
            description="Versões preservadas com número, status, origem, autor e data."
          >
            <AnnouncementVersionHistory
              condominiumId={condominiumId}
              announcementId={announcementId}
              versions={versions}
              currentVersionNumber={currentVersion.version_number}
              selectedVersionNumber={selectedVersion.version_number}
            />
          </SectionCard>

          {selectedVersion.sources.length > 0 ? (
            <SectionCard
              title="Fontes"
              description="Documentos do condomínio usados como base para fatos citados."
            >
              <AnnouncementSources
                condominiumId={condominiumId}
                sources={selectedVersion.sources}
              />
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

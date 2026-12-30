import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { CondominiumContextHeader } from "@/components/condominiums/condominium-context-header";
import { MinuteApprovedActions } from "@/components/minutes/minute-approved-actions";
import { MinuteEditor } from "@/components/minutes/minute-editor";
import { MinuteGaps } from "@/components/minutes/minute-gaps";
import { MinuteSectionsView } from "@/components/minutes/minute-sections-view";
import { MinuteSensitiveThemeAlert } from "@/components/minutes/minute-sensitive-theme-alert";
import { MinuteStatusBadge } from "@/components/minutes/minute-status-badge";
import { MinuteVersionHistory } from "@/components/minutes/minute-version-history";
import { DataList } from "@/components/shared/list-row";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getMinuteAiConfig } from "@/lib/ai/config";
import { MINUTE_ORIGIN_LABELS, getMinuteMeetingTypeLabel } from "@/lib/minutes/constants";
import { formatDateOnlyPtBr } from "@/lib/validation/date-only";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import {
  getMinuteDetail,
  getMinuteUsageSummary,
  minuteInputFromVersion,
} from "@/server/minutes/service";

export const metadata: Metadata = {
  title: "Ata",
};

export const dynamic = "force-dynamic";

interface MinuteDetailsPageProps {
  params: Promise<{ id: string; minuteId: string }>;
  searchParams: Promise<{ versao?: string | string[] }>;
}

export default async function MinuteDetailsPage({ params, searchParams }: MinuteDetailsPageProps) {
  const { id: rawCondominiumId, minuteId: rawMinuteId } = await params;
  const query = await searchParams;
  const context = await getAuthContext(`/condominios/${rawCondominiumId}/atas/${rawMinuteId}`);

  const condominiumIdResult = documentUuidSchema.safeParse(rawCondominiumId);
  const minuteIdResult = documentUuidSchema.safeParse(rawMinuteId);

  if (!condominiumIdResult.success || !minuteIdResult.success) {
    notFound();
  }

  const condominiumId = condominiumIdResult.data;
  const minuteId = minuteIdResult.data;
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
        operation: "view_minute",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const detail = await getMinuteDetail(supabase, condominiumId, minuteId);

  if (!detail) {
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "meeting_minute",
      resourceId: minuteId,
      metadata: {
        operation: "view_minute",
        attempted_resource_type: "meeting_minute",
        attempted_resource_id: minuteId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { minute, currentVersion, versions } = detail;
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
  const limits = getMinuteAiConfig();
  const usage = await getMinuteUsageSummary(supabase, condominiumId, {
    userHourlyLimit: limits.userHourlyLimit,
    orgMonthlyLimit: limits.orgMonthlyLimit,
  });
  const meetingForForm = minuteInputFromVersion(selectedVersion, minute) ?? {
    meetingType: minute.meeting_type,
    meetingTypeOther: minute.meeting_type_other,
    meetingDate: minute.meeting_date,
    meetingTime: minute.meeting_time,
    location: minute.location,
    participants: minute.participants,
    agendaItems: minute.agenda_items,
    deliberations: minute.deliberations,
    notes: minute.notes,
  };
  const meetingForEditor = minuteInputFromVersion(currentVersion, minute) ?? meetingForForm;
  const typeLabel = getMinuteMeetingTypeLabel(
    meetingForForm.meetingType,
    meetingForForm.meetingTypeOther,
  );
  const participantsLabel =
    meetingForForm.participants.length > 0
      ? meetingForForm.participants
          .map((participant) =>
            participant.role ? `${participant.name} (${participant.role})` : participant.name,
          )
          .join(", ")
      : "Não informado";

  return (
    <main className="flex flex-col gap-6">
      <CondominiumContextHeader
        condominiumId={condominiumId}
        condominiumName={condominium.name}
        active="minutes"
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Ata · Versão {selectedVersion.version_number}
            {isViewingCurrent ? " (atual)" : " (histórico)"}
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight break-words">
            {isViewingCurrent ? minute.title : selectedVersion.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            Autor: {minute.created_by_name} · Atualizado em {formatDateTimePtBr(minute.updated_at)}
            {isViewingCurrent && minute.status === "approved"
              ? ` · Aprovada por ${minute.approved_by_name ?? "síndico"} em ${formatDateTimePtBr(minute.approved_at)}`
              : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <MinuteStatusBadge status={minute.status} />
          {isViewingCurrent ? (
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href={`/condominios/${condominiumId}/atas`}>Voltar para atas</Link>
            </Button>
          ) : (
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href={`/condominios/${condominiumId}/atas/${minuteId}`}>
                Voltar para versão atual
              </Link>
            </Button>
          )}
        </div>
      </div>

      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          Transparência de IA e privacidade: o conteúdo foi gerado por inteligência artificial e/ou
          editado por você, usando somente as informações fornecidas na reunião — a IA não consulta
          documentos do condomínio, não inventa participantes, votações ou decisões, não aprova e
          não publica atas. Revise as lacunas e o texto antes de aprovar. Dados pessoais só devem
          constar quando fornecidos pelo síndico; o conteúdo não é gravado em logs de auditoria.
        </AlertDescription>
      </Alert>

      <MinuteSensitiveThemeAlert flags={selectedVersion.flags} />
      <MinuteGaps gaps={selectedVersion.gaps} />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        <div className="flex flex-col gap-6">
          {isViewingCurrent && minute.status === "draft" ? (
            <>
              <SectionCard
                title="Editar rascunho"
                description="Revise o título e o corpo, gere uma nova versão por IA ou exclua a ata. Se outra pessoa alterar esta ata, o sistema pedirá para recarregar antes de salvar."
              >
                <MinuteEditor
                  key={`${minute.id}-${minute.lock_version}`}
                  condominiumId={condominiumId}
                  minuteId={minuteId}
                  initialTitle={currentVersion.title}
                  initialBody={currentVersion.body}
                  initialLockVersion={minute.lock_version}
                  initialMeeting={meetingForEditor}
                  usage={usage}
                />
              </SectionCard>

              <SectionCard
                title="Seções estruturadas"
                description="Cabeçalho, participantes, pautas, deliberações, decisões identificadas e encerramento gerados nesta versão."
              >
                <MinuteSectionsView sections={currentVersion.sections} />
              </SectionCard>

              <SectionCard
                title="Dados da reunião"
                description="Informações fornecidas para gerar esta versão (também usadas para pré-preencher uma nova versão)."
              >
                <DataList
                  items={[
                    { label: "Tipo de reunião", value: typeLabel },
                    {
                      label: "Data da reunião",
                      value: formatDateOnlyPtBr(meetingForForm.meetingDate),
                    },
                    { label: "Hora", value: meetingForForm.meetingTime ?? "Não informada" },
                    { label: "Local", value: meetingForForm.location ?? "Não informado" },
                    { label: "Participantes", value: participantsLabel },
                    {
                      label: "Pautas",
                      value: `${meetingForForm.agendaItems.length} pauta(s) informada(s)`,
                    },
                  ]}
                />
              </SectionCard>
            </>
          ) : isViewingCurrent && minute.status === "approved" ? (
            <SectionCard
              title="Ata aprovada"
              description="Visualização do conteúdo aprovado. As versões anteriores são preservadas para consulta."
            >
              <div className="flex flex-col gap-4">
                <MinuteApprovedActions
                  condominiumId={condominiumId}
                  minuteId={minuteId}
                  expectedLockVersion={minute.lock_version}
                  minuteTitle={minute.title}
                  copyText={`${currentVersion.title}\n\n${currentVersion.body}`}
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <MinuteStatusBadge status={currentVersion.status} />
                  <span>
                    Aprovada por {minute.approved_by_name ?? "síndico"} em{" "}
                    {formatDateTimePtBr(minute.approved_at)} (versão {minute.approved_version}). A
                    cópia e a impressão estão disponíveis apenas para a versão aprovada atual.
                  </span>
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="break-words whitespace-pre-line text-sm">{currentVersion.body}</p>
                </div>
                <MinuteSectionsView sections={currentVersion.sections} />
              </div>
            </SectionCard>
          ) : (
            <SectionCard
              title={`Versão ${selectedVersion.version_number} da ata`}
              description="Visualização histórica somente leitura. As versões anteriores são preservadas para consulta."
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <MinuteStatusBadge status={selectedVersion.status} />
                  <span>{MINUTE_ORIGIN_LABELS[selectedVersion.origin]}</span>
                  <span>· {selectedVersion.author_name}</span>
                  <span>· {formatDateTimePtBr(selectedVersion.created_at)}</span>
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="break-words whitespace-pre-line text-sm">{selectedVersion.body}</p>
                </div>
                <MinuteSectionsView sections={selectedVersion.sections} />
                <div>
                  <Button asChild variant="outline">
                    <Link href={`/condominios/${condominiumId}/atas/${minuteId}`}>
                      Voltar para versão atual
                    </Link>
                  </Button>
                </div>
              </div>
            </SectionCard>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <SectionCard
            title="Histórico de versões"
            description="Versões preservadas com número, status, origem, autor e data."
          >
            <MinuteVersionHistory
              condominiumId={condominiumId}
              minuteId={minuteId}
              versions={versions}
              currentVersionNumber={currentVersion.version_number}
              selectedVersionNumber={selectedVersion.version_number}
            />
          </SectionCard>
        </div>
      </div>
    </main>
  );
}

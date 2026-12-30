import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { MinuteSectionsView } from "@/components/minutes/minute-sections-view";
import { PrintMinuteButton } from "@/components/minutes/print-minute-button";
import { Button } from "@/components/ui/button";
import { getMinuteMeetingTypeLabel } from "@/lib/minutes/constants";
import { formatDateOnlyPtBr } from "@/lib/validation/date-only";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { getMinuteDetail } from "@/server/minutes/service";
import { getProfileForUser } from "@/server/profile/service";

export const metadata: Metadata = {
  title: "Imprimir ata",
};

export const dynamic = "force-dynamic";

interface PrintMinutePageProps {
  params: Promise<{ id: string; minuteId: string }>;
}

export default async function PrintMinutePage({ params }: PrintMinutePageProps) {
  const { id: rawCondominiumId, minuteId: rawMinuteId } = await params;
  const context = await getAuthContext(
    `/condominios/${rawCondominiumId}/atas/${rawMinuteId}/imprimir`,
  );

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
        operation: "print_minute",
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
        operation: "print_minute",
        attempted_resource_type: "meeting_minute",
        attempted_resource_id: minuteId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { minute, currentVersion } = detail;

  if (minute.status !== "approved") {
    redirect(`/condominios/${condominiumId}/atas/${minuteId}`);
  }

  let sindicoName = minute.approved_by_name ?? "Síndico";

  try {
    const profile = await getProfileForUser(supabase, context.user.id);
    if (profile?.full_name) {
      sindicoName = profile.full_name;
    }
  } catch {
    // mantém o nome do aprovador como fallback
  }

  const meetingDateLabel = formatDateOnlyPtBr(minute.meeting_date);
  const approvedAtLabel = formatDateTimePtBr(minute.approved_at);
  const timeLabel = minute.meeting_time ? minute.meeting_time.slice(0, 5) : null;
  const typeLabel = getMinuteMeetingTypeLabel(minute.meeting_type, minute.meeting_type_other);

  return (
    <main className="flex flex-col gap-6" data-print-page>
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline">
          <Link href={`/condominios/${condominiumId}/atas/${minuteId}`}>Voltar para a ata</Link>
        </Button>
        <PrintMinuteButton />
      </div>

      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-lg border border-border bg-card p-8 text-card-foreground shadow-sm">
        <header className="flex flex-col gap-1 border-b border-border pb-4">
          <p className="font-display text-lg font-semibold tracking-tight">{condominium.name}</p>
          <p className="text-sm text-muted-foreground">
            Síndico: {sindicoName} · Reunião em {meetingDateLabel}
          </p>
          <p className="text-sm text-muted-foreground">
            Aprovada em {approvedAtLabel}
            {minute.approved_by_name ? ` por ${minute.approved_by_name}` : ""}
          </p>
        </header>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {typeLabel} · {meetingDateLabel}
            {timeLabel ? ` · ${timeLabel}` : ""}
            {minute.location ? ` · ${minute.location}` : ""}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight break-words sm:text-3xl">
            {currentVersion.title}
          </h1>
        </div>

        <div className="text-sm leading-relaxed break-words whitespace-pre-line sm:text-base">
          {currentVersion.body}
        </div>

        <MinuteSectionsView sections={currentVersion.sections} compact />

        <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
          Ata aprovada pelo síndico. Documento gerado no Síndico Assistente IA (Trygg Condo Tech); a
          IA não aprova nem publica atas e o conteúdo foi gerado a partir das informações fornecidas
          na reunião, sem consulta a documentos do condomínio.
        </footer>
      </article>
    </main>
  );
}

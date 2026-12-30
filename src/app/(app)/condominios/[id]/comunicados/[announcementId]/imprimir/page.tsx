import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PrintAnnouncementButton } from "@/components/announcements/print-announcement-button";
import { Button } from "@/components/ui/button";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { documentUuidSchema } from "@/lib/validation/document";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getAnnouncementDetail } from "@/server/announcements/service";
import { getCondominiumForOrganization } from "@/server/documents/service";
import { getProfileForUser } from "@/server/profile/service";

export const metadata: Metadata = {
  title: "Imprimir comunicado",
};

export const dynamic = "force-dynamic";

interface PrintAnnouncementPageProps {
  params: Promise<{ id: string; announcementId: string }>;
}

export default async function PrintAnnouncementPage({ params }: PrintAnnouncementPageProps) {
  const { id: rawCondominiumId, announcementId: rawAnnouncementId } = await params;
  const context = await getAuthContext(
    `/condominios/${rawCondominiumId}/comunicados/${rawAnnouncementId}/imprimir`,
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
        operation: "print_announcement",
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
        operation: "print_announcement",
        attempted_resource_type: "announcement",
        attempted_resource_id: announcementId,
        reason: "not_found_or_forbidden",
      },
    });
    notFound();
  }

  const { announcement, currentVersion } = detail;

  if (announcement.status !== "approved") {
    redirect(`/condominios/${condominiumId}/comunicados/${announcementId}`);
  }

  let sindicoName = announcement.approved_by_name ?? "Síndico";

  try {
    const profile = await getProfileForUser(supabase, context.user.id);
    if (profile?.full_name) {
      sindicoName = profile.full_name;
    }
  } catch {
    // mantém o nome do aprovador como fallback
  }

  return (
    <main className="flex flex-col gap-6" data-print-page>
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline">
          <Link href={`/condominios/${condominiumId}/comunicados/${announcementId}`}>
            Voltar para o comunicado
          </Link>
        </Button>
        <PrintAnnouncementButton />
      </div>

      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-lg border border-border bg-card p-8 text-card-foreground shadow-sm">
        <header className="flex flex-col gap-1 border-b border-border pb-4">
          <p className="font-display text-lg font-semibold tracking-tight">{condominium.name}</p>
          <p className="text-sm text-muted-foreground">
            Síndico: {sindicoName} · {formatDateTimePtBr(announcement.approved_at)}
          </p>
        </header>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {currentVersion.subject}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight break-words sm:text-3xl">
            {currentVersion.title}
          </h1>
        </div>

        <div className="text-sm leading-relaxed break-words whitespace-pre-line sm:text-base">
          {currentVersion.body}
        </div>

        <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
          Comunicado aprovado pelo síndico. Documento gerado no Síndico Assistente IA (Trygg Condo
          Tech); a IA não aprova nem publica comunicados.
        </footer>
      </article>
    </main>
  );
}

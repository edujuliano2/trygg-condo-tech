import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  Megaphone,
  Plus,
  Sparkles,
  UserCircle,
} from "lucide-react";

import { IndexingStatusBadge } from "@/components/documents/indexing-status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { ListRow } from "@/components/shared/list-row";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { getAiConfig } from "@/lib/ai/config";
import { formatDateTimePtBr } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getAiUsageSummary } from "@/server/assistant/service";
import type { AiUsageSummary } from "@/server/assistant/types";
import { listCondominiums, type CondominiumListItem } from "@/server/condominiums/service";
import {
  getOrganizationAnnouncementsOverview,
  getOrganizationDocumentsOverview,
  getOrganizationTasksOverview,
  type AnnouncementStatusSummary,
  type OrganizationDocumentsOverview,
  type TaskStatusSummary,
} from "@/server/dashboard/service";

export const metadata: Metadata = {
  title: "Painel",
};

export const dynamic = "force-dynamic";

const EMPTY_OVERVIEW: OrganizationDocumentsOverview = {
  total: 0,
  indexed: 0,
  inProgress: 0,
  failed: 0,
  notIndexed: 0,
  recent: [],
};

const EMPTY_ANNOUNCEMENTS: AnnouncementStatusSummary = { total: 0, approved: 0, draft: 0 };

const EMPTY_TASKS: TaskStatusSummary = {
  total: 0,
  pending: 0,
  inProgress: 0,
  overdue: 0,
  done: 0,
};

export default async function DashboardPage() {
  const context = await getAuthContext("/painel");
  const roleLabel = context.role === "owner" ? "Administrador" : "Usuário";

  let condominiums: CondominiumListItem[] = [];
  let overview: OrganizationDocumentsOverview = EMPTY_OVERVIEW;
  let announcementsOverview: AnnouncementStatusSummary = EMPTY_ANNOUNCEMENTS;
  let tasksOverview: TaskStatusSummary = EMPTY_TASKS;
  let aiUsage: AiUsageSummary | null = null;
  let aiConfig = { userHourlyLimit: 20, orgMonthlyLimit: 300 };
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominiums = await listCondominiums(supabase, context.organization.id);
    overview = await getOrganizationDocumentsOverview(supabase);
    announcementsOverview = await getOrganizationAnnouncementsOverview(supabase);
    tasksOverview = await getOrganizationTasksOverview(supabase);
    const config = getAiConfig();
    aiConfig = {
      userHourlyLimit: config.userHourlyLimit,
      orgMonthlyLimit: config.orgMonthlyLimit,
    };

    const firstCondominium = condominiums[0];

    if (firstCondominium) {
      aiUsage = await getAiUsageSummary(supabase, firstCondominium.id, {
        userLimitHour: config.userHourlyLimit,
        orgLimitMonth: config.orgMonthlyLimit,
      });
    }
  } catch {
    loadFailed = true;
  }

  const header = (
    <PageHeader
      title="Painel"
      description={
        <>
          Organização{" "}
          <span className="font-medium text-foreground">{context.organization.name}</span> · Papel:{" "}
          {roleLabel}
        </>
      }
      actions={
        <>
          <Button asChild>
            <Link href="/condominios/novo">
              <Plus className="size-4" aria-hidden="true" />
              Novo condomínio
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/perfil">
              <UserCircle className="size-4" aria-hidden="true" />
              Meu perfil
            </Link>
          </Button>
        </>
      }
    />
  );

  if (loadFailed) {
    return (
      <main className="flex flex-col gap-6">
        {header}
        <ErrorState
          title="Não foi possível carregar o painel"
          description="Ocorreu uma falha ao buscar os dados agora. Nenhuma alteração foi realizada."
          retryHref="/painel"
        />
      </main>
    );
  }

  const recentCondominiums = [...condominiums]
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
    .slice(0, 5);
  const condominiumNames = new Map(condominiums.map((item) => [item.id, item.name]));

  return (
    <main className="flex flex-col gap-8">
      {header}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Condomínios"
          value={condominiums.length}
          icon={<Building2 />}
          hint="Na sua organização"
        />
        <StatCard
          label="Documentos"
          value={overview.total}
          icon={<FileText />}
          hint={
            overview.inProgress > 0 || overview.failed > 0
              ? `${overview.inProgress} em indexação · ${overview.failed} com falha`
              : "Cadastro documental"
          }
        />
        <StatCard
          label="Indexados"
          value={overview.indexed}
          icon={<CheckCircle2 />}
          hint={
            overview.notIndexed > 0
              ? `${overview.notIndexed} sem indexação (formato)`
              : "Disponíveis para o assistente"
          }
        />
        <StatCard
          label="Comunicados"
          value={announcementsOverview.total}
          icon={<Megaphone />}
          hint={
            announcementsOverview.total > 0
              ? `${announcementsOverview.approved} aprovado(s) · ${announcementsOverview.draft} rascunho(s)`
              : "Nenhum comunicado ainda"
          }
        />
        <StatCard
          label="Tarefas"
          value={tasksOverview.pending + tasksOverview.inProgress}
          icon={<ClipboardList />}
          hint={
            tasksOverview.pending + tasksOverview.inProgress > 0
              ? tasksOverview.overdue > 0
                ? `${tasksOverview.overdue} atrasada(s)`
                : "Sem atrasos"
              : "Nenhuma pendente"
          }
        />
        <StatCard
          label="Perguntas de IA no mês"
          value={aiUsage ? `${aiUsage.orgUsedMonth}/${aiUsage.orgLimitMonth}` : "—"}
          icon={<Sparkles />}
          hint={
            aiUsage
              ? `Uso da organização · seu limite: ${aiConfig.userHourlyLimit}/hora`
              : "Disponível após cadastrar um condomínio"
          }
        />
      </div>

      <SectionCard
        title="Condomínios recentes"
        description="Acesse rapidamente os condomínios atualizados recentemente."
        action={
          condominiums.length > 0 ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/condominios">Ver todos</Link>
            </Button>
          ) : null
        }
      >
        {recentCondominiums.length === 0 ? (
          <EmptyState
            icon={<Building2 />}
            title="Nenhum condomínio cadastrado"
            description="Cadastre o primeiro condomínio da sua organização para começar a organizar documentos e usar o assistente."
            action={
              <Button asChild>
                <Link href="/condominios/novo">Cadastrar condomínio</Link>
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {recentCondominiums.map((condominium) => (
              <li key={condominium.id}>
                <ListRow
                  href={`/condominios/${condominium.id}`}
                  title={condominium.name}
                  description={condominium.address ?? "Endereço não informado"}
                  meta={`Atualizado em ${formatDateTimePtBr(condominium.updated_at)}`}
                  trailing={<ChevronRight className="size-4" aria-hidden="true" />}
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Documentos recentes"
        description="Últimos documentos enviados nos condomínios visíveis para você."
      >
        {overview.recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum documento enviado ainda. Abra um condomínio para enviar documentos em PDF, DOCX
            ou TXT.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {overview.recent.map((document) => (
              <li key={document.id}>
                <ListRow
                  href={`/condominios/${document.condominium_id}/documentos/${document.id}`}
                  title={document.title}
                  description={
                    condominiumNames.get(document.condominium_id) ?? "Condomínio não encontrado"
                  }
                  meta={`Enviado em ${formatDateTimePtBr(document.created_at)}`}
                  trailing={
                    <>
                      <IndexingStatusBadge status={document.indexing_status} />
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </main>
  );
}

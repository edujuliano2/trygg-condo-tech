import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Settings,
  Sparkles,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItemState = "link" | "disabled-context" | "soon";

export interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  state: NavItemState;
}

export interface NavSection {
  key: string;
  label: string;
  items: NavItem[];
}

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Extrai o id do condomínio de caminhos `/condominios/<uuid>/...`.
 */
export function resolveCondominiumIdFromPath(pathname: string | null | undefined): string | null {
  if (!pathname) {
    return null;
  }

  const match = pathname.match(/^\/condominios\/([^/]+)(?:\/|$)/);
  const candidate = match?.[1];

  if (!candidate || !UUID_SEGMENT.test(candidate)) {
    return null;
  }

  return candidate;
}

/**
 * Regras de item ativo da navegação (aria-current="page").
 */
export function isNavHrefActive(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) {
    return false;
  }

  if (href === "/painel" || href === "/perfil") {
    return pathname === href;
  }

  if (href === "/condominios") {
    return pathname === "/condominios" || pathname === "/condominios/novo";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Seções e itens do shell. Itens sem funcionalidade ficam como "Em breve"
 * (desabilitados); Documentos e Assistente IA são contextuais do condomínio.
 */
export function buildNavigationSections(condominiumId: string | null): NavSection[] {
  const documentsHref = condominiumId ? `/condominios/${condominiumId}/documentos` : undefined;
  const announcementsHref = condominiumId ? `/condominios/${condominiumId}/comunicados` : undefined;
  const minutesHref = condominiumId ? `/condominios/${condominiumId}/atas` : undefined;
  const tasksHref = condominiumId ? `/condominios/${condominiumId}/tarefas` : undefined;
  const assistantHref = condominiumId ? `/condominios/${condominiumId}/assistente` : undefined;

  return [
    {
      key: "overview",
      label: "Visão geral",
      items: [
        {
          key: "dashboard",
          label: "Painel",
          icon: LayoutDashboard,
          href: "/painel",
          state: "link",
        },
        {
          key: "activity",
          label: "Central de atividades",
          icon: Activity,
          state: "soon",
        },
      ],
    },
    {
      key: "management",
      label: "Gestão",
      items: [
        {
          key: "condominiums",
          label: "Meus condomínios",
          icon: Building2,
          href: "/condominios",
          state: "link",
        },
        {
          key: "documents",
          label: "Documentos",
          icon: FileText,
          href: documentsHref,
          state: documentsHref ? "link" : "disabled-context",
        },
        {
          key: "tasks",
          label: "Tarefas",
          icon: ClipboardList,
          href: tasksHref,
          state: tasksHref ? "link" : "disabled-context",
        },
        {
          key: "announcements",
          label: "Comunicados",
          icon: Megaphone,
          href: announcementsHref,
          state: announcementsHref ? "link" : "disabled-context",
        },
        {
          key: "minutes",
          label: "Atas e reuniões",
          icon: BookOpen,
          href: minutesHref,
          state: minutesHref ? "link" : "disabled-context",
        },
        {
          key: "risks",
          label: "Ocorrências e riscos",
          icon: AlertTriangle,
          state: "soon",
        },
      ],
    },
    {
      key: "intelligence",
      label: "Inteligência",
      items: [
        {
          key: "assistant",
          label: "Assistente IA",
          icon: Sparkles,
          href: assistantHref,
          state: assistantHref ? "link" : "disabled-context",
        },
      ],
    },
    {
      key: "settings",
      label: "Configurações",
      items: [
        {
          key: "profile",
          label: "Perfil",
          icon: UserCircle,
          href: "/perfil",
          state: "link",
        },
        {
          key: "team",
          label: "Equipe e permissões",
          icon: Users,
          state: "soon",
        },
        {
          key: "whatsapp",
          label: "Integração WhatsApp",
          icon: MessageCircle,
          state: "soon",
        },
        {
          key: "settings",
          label: "Configurações",
          icon: Settings,
          state: "soon",
        },
      ],
    },
  ];
}

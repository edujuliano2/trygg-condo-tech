"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Building2, LayoutDashboard, Menu, Sparkles, UserCircle } from "lucide-react";

import { BrandMark } from "@/components/brand/brand-mark";
import {
  CondominiumSwitcher,
  type CondominiumOption,
} from "@/components/layout/condominium-switcher";
import {
  buildNavigationSections,
  isNavHrefActive,
  resolveCondominiumIdFromPath,
} from "@/components/layout/navigation";
import { SidebarNavigation } from "@/components/layout/sidebar-navigation";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { OrgRole } from "@/server/auth/get-auth-context";

interface AppShellProps {
  organizationName: string;
  role: OrgRole;
  userEmail: string;
  userName?: string | null;
  condominiums: CondominiumOption[];
  children: React.ReactNode;
}

export function AppShell({
  organizationName,
  role,
  userEmail,
  userName,
  condominiums,
  children,
}: AppShellProps) {
  const pathname = usePathname() ?? "";
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const condominiumId = resolveCondominiumIdFromPath(pathname);
  const sections = buildNavigationSections(condominiumId);

  const assistantHref = condominiumId ? `/condominios/${condominiumId}/assistente` : undefined;

  const bottomItems: Array<{
    key: string;
    label: string;
    href?: string;
    icon: typeof LayoutDashboard;
  }> = [
    { key: "painel", label: "Painel", href: "/painel", icon: LayoutDashboard },
    { key: "condominios", label: "Condomínios", href: "/condominios", icon: Building2 },
    {
      key: "assistente",
      label: "Assistente",
      href: assistantHref,
      icon: Sparkles,
    },
    { key: "perfil", label: "Perfil", href: "/perfil", icon: UserCircle },
  ];

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#conteudo-principal"
        data-print-hide
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>

      <aside
        data-print-hide
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-72 lg:flex-col border-r border-sidebar-border bg-sidebar"
      >
        <div className="flex flex-col gap-1 border-b border-sidebar-border px-4 py-4">
          <Link
            href="/painel"
            className="rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <BrandMark size="sm" />
          </Link>
          <p className="truncate text-xs text-muted-foreground">{organizationName}</p>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNavigation pathname={pathname} sections={sections} />
        </div>
      </aside>

      <div className="app-shell-main flex min-h-screen flex-col lg:pl-72">
        <header
          data-print-hide
          className="sticky top-0 z-30 flex min-h-16 items-center gap-2 border-b border-border bg-card/95 px-4 backdrop-blur lg:px-6"
        >
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 lg:hidden"
                aria-label="Abrir navegação"
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 gap-0 p-0">
              <SheetHeader className="border-b border-border px-4 py-4">
                <SheetTitle asChild>
                  <Link href="/painel" className="inline-flex">
                    <BrandMark size="sm" />
                  </Link>
                </SheetTitle>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-3 py-4">
                <SidebarNavigation
                  pathname={pathname}
                  sections={sections}
                  onNavigate={() => setMobileNavOpen(false)}
                />
              </div>
            </SheetContent>
          </Sheet>

          <Link
            href="/painel"
            className="rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
          >
            <BrandMark variant="compact" size="sm" />
          </Link>

          <div className="min-w-0 flex-1">
            <CondominiumSwitcher condominiums={condominiums} />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <UserMenu
              userEmail={userEmail}
              userName={userName}
              organizationName={organizationName}
              role={role}
            />
          </div>
        </header>

        <div
          id="conteudo-principal"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none lg:px-8 lg:pb-10"
        >
          {children}
        </div>
      </div>

      <nav
        aria-label="Navegação inferior"
        data-print-hide
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {bottomItems.map((item) => {
          const Icon = item.icon;

          if (item.href) {
            const active = isNavHrefActive(pathname, item.href);

            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  active
                    ? "bg-primary/5 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          }

          return (
            <span
              key={item.key}
              aria-disabled="true"
              title="Selecione um condomínio para acessar o assistente"
              className="flex min-h-14 flex-1 cursor-not-allowed flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium text-muted-foreground opacity-60"
            >
              <Icon className="size-5" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
          );
        })}
      </nav>
    </div>
  );
}

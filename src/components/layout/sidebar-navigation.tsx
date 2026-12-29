import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { isNavHrefActive, type NavSection } from "@/components/layout/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavigationProps {
  pathname: string;
  sections: NavSection[];
  onNavigate?: () => void;
}

const ITEM_BASE =
  "flex min-h-10 w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";
const ITEM_ACTIVE = "bg-sidebar-accent text-sidebar-accent-foreground";
const ITEM_IDLE =
  "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground";
const ITEM_DISABLED = "cursor-not-allowed text-muted-foreground opacity-70";

export function SidebarNavigation({ pathname, sections, onNavigate }: SidebarNavigationProps) {
  return (
    <nav aria-label="Navegação principal" className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.key} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {section.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;

              if (item.state === "link" && item.href) {
                const active = isNavHrefActive(pathname, item.href);

                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={onNavigate}
                      className={cn(ITEM_BASE, active ? ITEM_ACTIVE : ITEM_IDLE)}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              }

              const isSoon = item.state === "soon";

              return (
                <li key={item.key}>
                  <span
                    aria-disabled="true"
                    title={isSoon ? "Em breve" : "Selecione um condomínio para acessar"}
                    className={cn(ITEM_BASE, ITEM_DISABLED)}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                    {isSoon ? (
                      <Badge
                        variant="outline"
                        className="ml-auto border-border px-1.5 py-0 text-[10px] font-medium text-muted-foreground"
                      >
                        Em breve
                      </Badge>
                    ) : (
                      <span className="ml-auto hidden text-[10px] font-normal text-muted-foreground xl:inline">
                        Escolha um condomínio
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

import Link from "next/link";

import { BrandMark } from "@/components/brand/brand-mark";
import { UserMenu } from "@/components/layout/user-menu";
import type { OrgRole } from "@/server/auth/get-auth-context";

interface HeaderProps {
  organizationName: string;
  role: OrgRole;
  userEmail: string;
}

export function Header({ organizationName, role, userEmail }: HeaderProps) {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/painel"
            className="rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <BrandMark size="sm" />
          </Link>
          <nav aria-label="Navegação principal" className="flex items-center gap-3 text-sm">
            <Link
              href="/painel"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Painel
            </Link>
            <Link
              href="/condominios"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Condomínios
            </Link>
            <Link
              href="/perfil"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Perfil
            </Link>
          </nav>
        </div>
        <UserMenu userEmail={userEmail} organizationName={organizationName} role={role} />
      </div>
    </header>
  );
}

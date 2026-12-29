"use client";

import Link from "next/link";
import { useRef } from "react";
import { ChevronDown, LogOut, User } from "lucide-react";

import { signOutAction } from "@/app/(app)/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getInitials } from "@/lib/format";
import type { OrgRole } from "@/server/auth/get-auth-context";

interface UserMenuProps {
  userEmail: string;
  userName?: string | null;
  organizationName: string;
  role: OrgRole;
}

const ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Administrador",
  member: "Usuário",
};

export function UserMenu({ userEmail, userName, organizationName, role }: UserMenuProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const displayName = userName?.trim() || userEmail || "Usuário";

  return (
    <>
      <form ref={formRef} action={signOutAction} className="hidden" aria-hidden="true">
        <button type="submit" tabIndex={-1} />
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Menu do usuário"
            className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card py-1 pr-2.5 pl-1 text-left transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-10"
          >
            <Avatar className="size-8">
              <AvatarFallback className="text-xs">{getInitials(displayName)}</AvatarFallback>
            </Avatar>
            <span className="hidden max-w-36 flex-col leading-tight md:flex">
              <span className="truncate text-xs font-medium">{displayName}</span>
              <span className="truncate text-[10px] text-muted-foreground">{organizationName}</span>
            </span>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>
            <span className="block truncate">{displayName}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {userEmail}
            </span>
            <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
              {organizationName} · {ROLE_LABEL[role]}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/perfil">
              <User className="size-4" aria-hidden="true" />
              Meu perfil
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              formRef.current?.requestSubmit();
            }}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

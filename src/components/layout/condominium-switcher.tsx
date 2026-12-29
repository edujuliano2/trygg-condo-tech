"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";

import { resolveCondominiumIdFromPath } from "@/components/layout/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface CondominiumOption {
  id: string;
  name: string;
}

interface CondominiumSwitcherProps {
  condominiums: CondominiumOption[];
}

export function CondominiumSwitcher({ condominiums }: CondominiumSwitcherProps) {
  const pathname = usePathname();
  const currentId = resolveCondominiumIdFromPath(pathname);
  const current = condominiums.find((condominium) => condominium.id === currentId) ?? null;
  const triggerLabel = current
    ? current.name
    : condominiums.length > 0
      ? "Selecionar condomínio"
      : "Sem condomínios";
  const mobileLabel = current
    ? current.name
    : condominiums.length > 0
      ? "Condomínio"
      : "Sem condomínios";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Selecionar condomínio"
          className="h-11 max-w-44 justify-between gap-2 sm:h-9 sm:max-w-64"
        >
          <Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate sm:hidden">{mobileLabel}</span>
          <span className="hidden truncate sm:inline">{triggerLabel}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Condomínios</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {condominiums.length === 0 ? (
          <DropdownMenuItem asChild>
            <Link href="/condominios/novo">
              <Plus className="size-4" aria-hidden="true" />
              Cadastrar condomínio
            </Link>
          </DropdownMenuItem>
        ) : (
          condominiums.map((condominium) => (
            <DropdownMenuItem key={condominium.id} asChild>
              <Link
                href={`/condominios/${condominium.id}`}
                aria-current={condominium.id === currentId ? "page" : undefined}
              >
                <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1 truncate">{condominium.name}</span>
                {condominium.id === currentId ? (
                  <Check className="size-4 text-copper" aria-hidden="true" />
                ) : null}
              </Link>
            </DropdownMenuItem>
          ))
        )}
        {condominiums.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/condominios">
                <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
                Ver todos os condomínios
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

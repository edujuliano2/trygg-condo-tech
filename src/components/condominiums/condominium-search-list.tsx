"use client";

import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";

import { ListRow } from "@/components/shared/list-row";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTimePtBr, normalizeSearchText } from "@/lib/format";
import type { CondominiumListItem } from "@/server/condominiums/service";

interface CondominiumSearchListProps {
  condominiums: CondominiumListItem[];
}

export function CondominiumSearchList({ condominiums }: CondominiumSearchListProps) {
  const [query, setQuery] = useState("");
  const normalizedQuery = normalizeSearchText(query);
  const filtered = normalizedQuery
    ? condominiums.filter((condominium) =>
        normalizeSearchText(`${condominium.name} ${condominium.address ?? ""}`).includes(
          normalizedQuery,
        ),
      )
    : condominiums;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex max-w-md flex-col gap-1.5">
        <Label htmlFor="condominium-search">Buscar condomínios</Label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="condominium-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nome ou endereço"
            className="pl-9"
          />
        </div>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {filtered.length} de {condominiums.length} condomínio(s)
      </p>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum condomínio encontrado para “{query.trim()}”.
        </p>
      ) : (
        <ul className="grid gap-3">
          {filtered.map((condominium) => (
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
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { listCondominiums, type CondominiumListItem } from "@/server/condominiums/service";

export const metadata: Metadata = {
  title: "Condomínios",
};

export const dynamic = "force-dynamic";

export default async function CondominiumsPage() {
  const context = await getAuthContext("/condominios");

  let condominiums: CondominiumListItem[] = [];
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominiums = await listCondominiums(supabase, context.organization.id);
  } catch {
    loadFailed = true;
  }

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Condomínios</h1>
          <p className="text-sm text-muted-foreground">
            Condomínios da organização{" "}
            <span className="font-medium text-foreground">{context.organization.name}</span>.
          </p>
        </div>

        <Button asChild>
          <Link href="/condominios/novo">Novo condomínio</Link>
        </Button>
      </div>

      {loadFailed ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Não foi possível carregar os condomínios</CardTitle>
            <CardDescription>
              Ocorreu uma falha ao buscar a lista agora. Nenhuma alteração foi realizada.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Tente novamente em instantes.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href="/condominios">Tentar novamente</Link>
            </Button>
          </CardFooter>
        </Card>
      ) : condominiums.length === 0 ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Nenhum condomínio cadastrado</CardTitle>
            <CardDescription>
              Comece cadastrando o primeiro condomínio da sua organização.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Você poderá cadastrar e editar os condomínios administrados pela sua organização.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href="/condominios/novo">Cadastrar condomínio</Link>
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <ul className="grid max-w-3xl gap-3">
          {condominiums.map((condominium) => (
            <li key={condominium.id}>
              <Link
                href={`/condominios/${condominium.id}`}
                className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-medium">{condominium.name}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {condominium.address ?? "Endereço não informado"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                  Ver detalhes
                  <ChevronRight className="size-4" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

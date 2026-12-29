import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CondominiumForm } from "@/components/condominiums/condominium-form";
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
import { condominiumIdSchema } from "@/lib/validation/condominium";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { getCondominiumById, type CondominiumRow } from "@/server/condominiums/service";

export const metadata: Metadata = {
  title: "Detalhes do condomínio",
};

export const dynamic = "force-dynamic";

interface CondominiumDetailsPageProps {
  params: Promise<{ id: string }>;
}

export default async function CondominiumDetailsPage({ params }: CondominiumDetailsPageProps) {
  const { id: rawId } = await params;
  const context = await getAuthContext(`/condominios/${rawId}`);

  const idResult = condominiumIdSchema.safeParse(rawId);

  if (!idResult.success) {
    notFound();
  }

  const condominiumId = idResult.data;
  let condominium: CondominiumRow | null = null;
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    condominium = await getCondominiumById(supabase, context.organization.id, condominiumId);
  } catch {
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <main className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <Link
            href="/condominios"
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            ← Voltar para condomínios
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Detalhes do condomínio</h1>
        </div>

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Não foi possível carregar o condomínio</CardTitle>
            <CardDescription>
              Ocorreu uma falha ao buscar os dados agora. Nenhuma alteração foi realizada.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Tente novamente em instantes.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href={`/condominios/${condominiumId}`}>Tentar novamente</Link>
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  }

  if (!condominium) {
    // Não revela se o condomínio existe em outra organização (ER-05).
    await writeAuditLog({
      actorUserId: context.user.id,
      organizationId: context.organization.id,
      action: AUDIT_ACTIONS.SECURITY_ACCESS_DENIED,
      resourceType: "condominium",
      resourceId: condominiumId,
      metadata: {
        operation: "view_condominium",
        attempted_resource_type: "condominium",
        attempted_resource_id: condominiumId,
        reason: "not_found_or_forbidden",
      },
    });

    notFound();
  }

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/condominios"
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para condomínios
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{condominium.name}</h1>
        <p className="text-sm text-muted-foreground">
          Informações individualizadas deste condomínio na organização{" "}
          <span className="font-medium text-foreground">{context.organization.name}</span>.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Informações</CardTitle>
          <CardDescription>Dados cadastrais atuais do condomínio.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4">
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Nome
              </dt>
              <dd className="text-sm font-medium break-words">{condominium.name}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Endereço
              </dt>
              <dd className="text-sm break-words">
                {condominium.address ?? (
                  <span className="text-muted-foreground">Endereço não informado</span>
                )}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <div className="flex max-w-2xl flex-wrap gap-3">
        <Button asChild>
          <Link href={`/condominios/${condominium.id}/documentos`}>Documentos do condomínio</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/condominios/${condominium.id}/assistente`}>Assistente de IA</Link>
        </Button>
      </div>

      <div className="max-w-2xl">
        <CondominiumForm
          mode="edit"
          condominium={{
            id: condominium.id,
            name: condominium.name,
            address: condominium.address,
          }}
        />
      </div>
    </main>
  );
}

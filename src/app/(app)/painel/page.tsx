import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAuthContext } from "@/server/auth/get-auth-context";

export const metadata: Metadata = {
  title: "Painel",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const context = await getAuthContext("/painel");
  const roleLabel = context.role === "owner" ? "Administrador" : "Usuário";

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <p className="text-sm text-muted-foreground">
          Organização:{" "}
          <span className="font-medium text-foreground">{context.organization.name}</span> · Papel:{" "}
          {roleLabel}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bem-vindo(a)</CardTitle>
          <CardDescription>
            Você está autenticado como {context.user.email ?? "usuário"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>
            A partir daqui você poderá administrar os condomínios da sua organização e manter seus
            dados de perfil atualizados.
          </p>
        </CardContent>
        <CardFooter className="mt-2 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/condominios">Condomínios</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/perfil">Meu perfil</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}

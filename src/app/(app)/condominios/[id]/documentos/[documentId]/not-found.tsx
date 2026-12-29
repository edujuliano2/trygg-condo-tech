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

export default function DocumentNotFound() {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Documento não encontrado</h1>
        <p className="text-sm text-muted-foreground">
          O documento informado não está disponível para a sua conta.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Documento não encontrado</CardTitle>
          <CardDescription>
            O endereço acessado não existe ou você não tem permissão para visualizá-lo.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>Volte para a área de condomínios para continuar.</p>
        </CardContent>
        <CardFooter className="mt-6">
          <Button asChild variant="outline">
            <Link href="/condominios">Voltar para condomínios</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}

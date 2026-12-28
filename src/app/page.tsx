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

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-8 px-4 py-12">
      <div className="flex max-w-2xl flex-col gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Síndico Assistente IA</h1>
        <p className="text-base text-muted-foreground sm:text-lg">
          Administre múltiplos condomínios em um único ambiente, com dados isolados por organização
          e segurança desde a fundação.
        </p>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Acesse sua conta</CardTitle>
          <CardDescription>
            Entre na plataforma ou crie sua conta para começar a cadastrar seus condomínios.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button asChild>
            <Link href="/login">Entrar</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/cadastro">Criar conta</Link>
          </Button>
        </CardContent>
        <CardFooter className="text-xs text-muted-foreground">
          Trygg Condo Tech — Incremento 1 (Fundação)
        </CardFooter>
      </Card>
    </main>
  );
}

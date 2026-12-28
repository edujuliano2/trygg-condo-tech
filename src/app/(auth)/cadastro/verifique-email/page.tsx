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

export const metadata: Metadata = {
  title: "Verifique seu e-mail",
};

export default function VerifyEmailPage() {
  return (
    <main>
      <Card>
        <CardHeader>
          <CardTitle>Verifique seu e-mail</CardTitle>
          <CardDescription>
            Enviamos um link de confirmação para o endereço informado no cadastro.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            Para ativar sua conta e acessar a plataforma, abra a mensagem recebida e clique no link
            de confirmação. O acesso só é liberado após a confirmação do e-mail.
          </p>
          <p>Não encontrou o e-mail? Verifique também as pastas de spam ou lixo eletrônico.</p>
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-3">
          <Button asChild className="w-full">
            <Link href="/login">Ir para o login</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}

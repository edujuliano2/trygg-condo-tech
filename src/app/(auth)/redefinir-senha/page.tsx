import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";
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

export const metadata: Metadata = {
  title: "Redefinir senha",
};

export const dynamic = "force-dynamic";

interface ResetPasswordPageProps {
  searchParams: Promise<{ status?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;
  const status = typeof params.status === "string" ? params.status : undefined;

  let hasSession = false;

  if (status !== "token_invalido") {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.getUser();
      hasSession = Boolean(!error && data.user);
    } catch {
      hasSession = false;
    }
  }

  if (!hasSession) {
    return (
      <main>
        <Card className="shadow-md">
          <CardHeader className="gap-2">
            <div className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive-strong">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <CardTitle as="h1" className="text-xl">
              Link inválido ou expirado
            </CardTitle>
            <CardDescription>O link de recuperação de senha é inválido ou expirou.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Sua senha não foi alterada. Solicite um novo link para redefinir a senha.</p>
          </CardContent>
          <CardFooter className="mt-6 flex flex-col gap-4">
            <Button asChild size="lg" className="w-full">
              <Link href="/recuperar-senha">Solicitar novo link</Link>
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              <Link
                href="/login"
                className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Voltar para o login
              </Link>
            </p>
          </CardFooter>
        </Card>
      </main>
    );
  }

  return (
    <main>
      <ResetPasswordForm />
    </main>
  );
}

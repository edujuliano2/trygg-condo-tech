import type { Metadata } from "next";
import Link from "next/link";

import { EmailForm } from "@/components/profile/email-form";
import { NameForm } from "@/components/profile/name-form";
import { PasswordForm } from "@/components/profile/password-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { getProfileForUser, type ProfileRow } from "@/server/profile/service";

export const metadata: Metadata = {
  title: "Perfil",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const context = await getAuthContext("/perfil");

  let profile: ProfileRow | null = null;
  let loadFailed = false;

  try {
    const supabase = await createSupabaseServerClient();
    profile = await getProfileForUser(supabase, context.user.id);
  } catch {
    loadFailed = true;
  }

  if (loadFailed || !profile) {
    return (
      <main className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Perfil</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie seus dados pessoais, e-mail e senha.
          </p>
        </div>

        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>Não foi possível carregar seu perfil</CardTitle>
            <CardDescription>
              Ocorreu uma falha ao buscar seus dados agora. Nenhuma alteração foi realizada.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>Tente novamente em instantes.</p>
          </CardContent>
          <CardFooter className="mt-6">
            <Button asChild>
              <Link href="/perfil">Tentar novamente</Link>
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  }

  const pendingEmail =
    typeof context.user.new_email === "string" && context.user.new_email.length > 0
      ? context.user.new_email
      : null;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Perfil</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie seus dados pessoais, e-mail e senha.
        </p>
      </div>

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Dados da conta</CardTitle>
          <CardDescription>Informações visíveis na sua conta.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Nome
              </dt>
              <dd className="text-sm font-medium break-words">{profile.full_name}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                E-mail
              </dt>
              <dd className="text-sm font-medium break-all">{profile.email}</dd>
            </div>
          </dl>
        </CardContent>
        {pendingEmail ? (
          <CardFooter>
            <Alert className="w-full">
              <AlertDescription>
                Alteração de e-mail pendente de confirmação para{" "}
                <span className="font-medium break-all">{pendingEmail}</span>. O e-mail atual
                continua ativo até a confirmação.
              </AlertDescription>
            </Alert>
          </CardFooter>
        ) : null}
      </Card>

      <div className="grid max-w-3xl gap-6">
        <NameForm initialName={profile.full_name} />
        <div className="grid gap-6 lg:grid-cols-2">
          <EmailForm currentEmail={profile.email} pendingEmail={pendingEmail} />
          <PasswordForm />
        </div>
      </div>
    </main>
  );
}

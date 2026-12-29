import type { Metadata } from "next";

import { EmailForm } from "@/components/profile/email-form";
import { NameForm } from "@/components/profile/name-form";
import { PasswordForm } from "@/components/profile/password-form";
import { DataList } from "@/components/shared/list-row";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
        <PageHeader title="Perfil" description="Gerencie seus dados pessoais, e-mail e senha." />
        <ErrorState
          title="Não foi possível carregar seu perfil"
          description="Ocorreu uma falha ao buscar seus dados agora. Nenhuma alteração foi realizada."
          retryHref="/perfil"
        />
      </main>
    );
  }

  const pendingEmail =
    typeof context.user.new_email === "string" && context.user.new_email.length > 0
      ? context.user.new_email
      : null;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader title="Perfil" description="Gerencie seus dados pessoais, e-mail e senha." />

      <SectionCard
        title="Dados da conta"
        description="Informações visíveis na sua conta."
        className="max-w-3xl"
      >
        <div className="flex flex-col gap-4">
          <DataList
            items={[
              { label: "Nome", value: <span className="break-words">{profile.full_name}</span> },
              { label: "E-mail", value: <span className="break-all">{profile.email}</span> },
              { label: "Organização", value: context.organization.name },
              {
                label: "Papel",
                value: context.role === "owner" ? "Administrador" : "Usuário",
              },
            ]}
          />
          {pendingEmail ? (
            <Alert variant="warning">
              <AlertDescription>
                Alteração de e-mail pendente de confirmação para{" "}
                <span className="font-medium break-all">{pendingEmail}</span>. O e-mail atual
                continua ativo até a confirmação.
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      </SectionCard>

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

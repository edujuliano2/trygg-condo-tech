import { AppShell } from "@/components/layout/app-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/server/auth/get-auth-context";
import { listCondominiums, type CondominiumListItem } from "@/server/condominiums/service";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await getAuthContext("/painel");

  let condominiums: CondominiumListItem[] = [];

  try {
    const supabase = await createSupabaseServerClient();
    condominiums = await listCondominiums(supabase, context.organization.id);
  } catch {
    condominiums = [];
  }

  const userName =
    typeof context.user.user_metadata?.full_name === "string"
      ? context.user.user_metadata.full_name
      : null;

  return (
    <AppShell
      organizationName={context.organization.name}
      role={context.role}
      userEmail={context.user.email ?? ""}
      userName={userName}
      condominiums={condominiums.map((condominium) => ({
        id: condominium.id,
        name: condominium.name,
      }))}
    >
      {children}
    </AppShell>
  );
}

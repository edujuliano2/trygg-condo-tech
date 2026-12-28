import { Header } from "@/components/layout/header";
import { getAuthContext } from "@/server/auth/get-auth-context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await getAuthContext("/painel");

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        organizationName={context.organization.name}
        role={context.role}
        userEmail={context.user.email ?? ""}
      />
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</div>
    </div>
  );
}

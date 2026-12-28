import { signOutAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import type { OrgRole } from "@/server/auth/get-auth-context";

interface UserMenuProps {
  userEmail: string;
  organizationName: string;
  role: OrgRole;
}

const ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Administrador",
  member: "Usuário",
};

export function UserMenu({ userEmail, organizationName, role }: UserMenuProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <div className="text-right leading-tight">
        <p className="font-medium">{organizationName}</p>
        <p className="text-muted-foreground">
          {ROLE_LABEL[role]} · {userEmail}
        </p>
      </div>
      <form action={signOutAction}>
        <Button type="submit" variant="outline" size="sm">
          Sair
        </Button>
      </form>
    </div>
  );
}

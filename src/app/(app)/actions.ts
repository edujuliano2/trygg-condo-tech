"use server";

import { redirect } from "next/navigation";

import { describeError, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/server/audit/audit-logger";
import { AUDIT_ACTIONS } from "@/server/audit/events";

export async function signOutAction(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;

    if (user) {
      let organizationId: string | null = null;

      try {
        const { data: membership } = await supabase
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        const row = membership as unknown as { organization_id?: string } | null;
        organizationId = row?.organization_id ?? null;
      } catch {
        // Melhor esforço para auditoria.
      }

      await writeAuditLog({
        actorUserId: user.id,
        organizationId,
        action: AUDIT_ACTIONS.AUTH_LOGOUT,
        resourceType: "user",
        resourceId: user.id,
        metadata: {},
      });
    }

    await supabase.auth.signOut();
  } catch (error) {
    logger.error("auth.logout_failed", describeError(error));
  }

  redirect("/login");
}

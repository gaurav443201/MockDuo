import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminAuthResult =
  | {
      ok: true;
      userId: string;
      email: string | null;
      fullName: string;
    }
  | {
      ok: false;
      status: 401 | 403;
      error: string;
    };

export async function requireAdminUser(): Promise<AdminAuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, full_name, is_admin, is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_admin || profile.is_suspended) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Server check verified you do not have admin access.",
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: profile.email ?? user.email ?? null,
    fullName: profile.full_name?.trim() || "Admin",
  };
}

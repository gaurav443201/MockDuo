import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/auth/admin-server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { AdminPanel } from "@/components/admin-panel";

export default async function AdminPage() {
  if (!getSupabaseEnv().isConfigured) {
    return null;
  }

  const auth = await requireAdminUser();
  if (!auth.ok) {
    redirect(auth.status === 401 ? "/login" : "/dashboard");
  }

  return <AdminPanel currentAdminId={auth.userId} />;
}

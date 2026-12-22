import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Profile } from "@/types/database";
import { ProfileForm } from "@/components/profile-form";

export default async function ProfilePage() {
  if (!getSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const fallbackName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Your Profile
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Update your college details, technical skills, and private resume PDF.
        </p>
      </div>

      <ProfileForm
        userId={user.id}
        userEmail={user.email ?? ""}
        initialProfile={(data as Profile | null) ?? null}
        fallbackName={fallbackName}
      />
    </div>
  );
}

import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { SetupForm } from "@/components/setup-form";

export default async function SetupPage() {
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Interview Setup
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose your role, domain, and level, test your camera and microphone,
          and confirm transcription consent.
        </p>
      </div>

      <SetupForm userId={user.id} />
    </div>
  );
}

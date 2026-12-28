import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { Navbar } from "@/components/navbar";
import { SupabaseConfigBanner } from "@/components/supabase-config-banner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <SupabaseConfigBanner />
        </main>
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, is_admin, is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  const fallbackName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null;

  if (profile?.is_suspended) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar
          userEmail={user.email}
          userName={profile?.full_name || fallbackName}
          isAdmin={false}
        />
        <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Account Suspended</AlertTitle>
            <AlertDescription>
              Your MockDuo account has been temporarily suspended by a
              moderator. Contact your administrator if you believe this is a
              mistake.
            </AlertDescription>
          </Alert>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background print:bg-white">
      <Navbar
        userEmail={user.email}
        userName={profile?.full_name || fallbackName}
        isAdmin={Boolean(profile?.is_admin)}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:px-0 print:py-0">
        {children}
      </main>
    </div>
  );
}

import Link from "next/link";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { SupabaseConfigBanner } from "@/components/supabase-config-banner";

export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isConfigured } = getSupabaseEnv();

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-semibold text-foreground"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-base font-bold text-primary-foreground">
              M
            </span>
            <span className="text-xl tracking-tight">MockDuo</span>
          </Link>
        </div>

        {!isConfigured && <SupabaseConfigBanner />}

        {children}
      </div>
    </div>
  );
}

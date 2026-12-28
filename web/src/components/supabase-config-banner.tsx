import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function SupabaseConfigBanner() {
  return (
    <Alert variant="warning">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Supabase is not configured yet</AlertTitle>
      <AlertDescription>
        Copy <code>.env.example</code> to <code>.env.local</code> inside{" "}
        <code>web/</code> and add your <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> (or{" "}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>), then restart the dev
        server.
      </AlertDescription>
    </Alert>
  );
}

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { WaitingRoom } from "@/components/waiting-room";

interface QueuePageProps {
  searchParams: Promise<{
    queueId?: string;
    role?: string;
    domain?: string;
    level?: string;
  }>;
}

export default async function QueuePage({ searchParams }: QueuePageProps) {
  if (!getSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const admin = createAdminClient();

  // If the user already has an active/paused session, jump straight there.
  const { data: existingSession } = await admin
    .from("interview_sessions")
    .select("id")
    .or(`p1_id.eq.${user.id},p2_id.eq.${user.id}`)
    .in("status", ["active", "paused_disconnect"])
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingSession) {
    redirect(`/room/${existingSession.id}`);
  }

  let queueId = params.queueId?.trim() || "";
  let role: "P1" | "P2" = params.role === "P2" ? "P2" : "P1";
  let domain = params.domain || "DSA";
  let level = params.level || "Easy";

  if (!queueId) {
    const { data: activeQueue } = await admin
      .from("match_queue")
      .select("id, role, domain, level")
      .eq("user_id", user.id)
      .eq("status", "waiting")
      .order("joined_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeQueue) {
      redirect("/setup");
    }

    queueId = activeQueue.id;
    role = activeQueue.role as "P1" | "P2";
    domain = activeQueue.domain;
    level = activeQueue.level;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Waiting Queue
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pairing you with the next available partner in your track.
        </p>
      </div>

      <WaitingRoom
        queueId={queueId}
        role={role}
        domain={domain}
        level={level}
      />
    </div>
  );
}

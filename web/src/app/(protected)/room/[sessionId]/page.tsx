import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { loadAuthorizedSession } from "@/lib/interview/session-server";
import { LiveRoom } from "@/components/live-room";
import { AiInterviewRoom } from "@/components/ai-interview-room";

interface RoomPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function RoomPage({ params }: RoomPageProps) {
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

  const { sessionId } = await params;
  const authSession = await loadAuthorizedSession(sessionId, user.id);

  if (!authSession) {
    redirect("/dashboard");
  }

  if (authSession.session.status === "completed") {
    redirect(`/reports/${sessionId}`);
  }

  if (authSession.session.session_mode === "ai") {
    return <AiInterviewRoom sessionId={sessionId} />;
  }

  return <LiveRoom sessionId={sessionId} userId={user.id} />;
}

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getLeaderboardsData } from "@/lib/interview/leaderboard-server";
import { LeaderboardsView } from "@/components/leaderboards-view";

export default async function LeaderboardsPage() {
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

  const data = await getLeaderboardsData({
    viewerId: user.id,
    domain: "All",
    period: "month",
    college: "All",
    mode: "All",
  });

  return (
    <LeaderboardsView
      initialInterviewees={data.interviewees}
      initialInterviewers={data.interviewers}
      colleges={data.colleges}
    />
  );
}

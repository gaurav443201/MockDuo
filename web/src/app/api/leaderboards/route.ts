import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getLeaderboardsData } from "@/lib/interview/leaderboard-server";
import {
  DOMAINS,
  SESSION_MODES,
  type Domain,
  type SessionMode,
} from "@/types/database";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = request.nextUrl.searchParams;
    const rawDomain = params.get("domain") || "All";
    const domain: "All" | Domain =
      rawDomain !== "All" && DOMAINS.includes(rawDomain as Domain)
        ? (rawDomain as Domain)
        : "All";

    const period = params.get("period") === "week" ? "week" : "month";
    const rawMode = params.get("mode") || "All";
    const mode: "All" | SessionMode =
      rawMode !== "All" && SESSION_MODES.includes(rawMode as SessionMode)
        ? (rawMode as SessionMode)
        : "All";

    const college = params.get("college") || "All";

    const data = await getLeaderboardsData({
      viewerId: user.id,
      domain,
      period,
      college,
      mode,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not load leaderboards.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

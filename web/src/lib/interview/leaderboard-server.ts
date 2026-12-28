import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Domain,
  LeaderboardIntervieweeEntry,
  LeaderboardInterviewerEntry,
  Level,
  QuestionMark,
  SessionMode,
} from "@/types/database";

export interface LeaderboardFilterParams {
  viewerId: string;
  domain?: "All" | Domain;
  period?: "week" | "month";
  college?: string;
  mode?: "All" | SessionMode;
}

interface ReportRow {
  session_id: string;
  session_mode: SessionMode;
  p1_id: string;
  p2_id: string | null;
  domain: Domain;
  level: Level;
  readiness_score: number;
  meets_min_questions: boolean;
  created_at: string;
}

interface ProfileLiteRow {
  id: string;
  full_name: string | null;
  college: string | null;
  hide_leaderboard_name: boolean | null;
  is_suspended: boolean | null;
}

interface RatingRow {
  session_id: string;
  p2_id: string;
  stars: number;
}

interface QuestionCompareRow {
  session_id: string;
  mark: QuestionMark | null;
  ai_mark: QuestionMark | null;
}

const LEVEL_WEIGHT: Record<Level, number> = {
  Easy: 1.0,
  Medium: 1.25,
  Hard: 1.5,
};

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function getIsoWeekKey(dateIso: string): string {
  const d = new Date(dateIso);
  const utc = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function sanitizeIdentity(
  profile: ProfileLiteRow | undefined,
  viewerId: string,
  fallbackLabel: string,
  userId: string,
) {
  const isHidden = Boolean(profile?.hide_leaderboard_name);
  // Perform masking strictly on the server so real name/college never reach browser payloads.
  if (isHidden) {
    return {
      displayName: "Anonymous Student",
      college: "",
      isAnonymous: true,
      isSelf: userId === viewerId,
    };
  }
  return {
    displayName: profile?.full_name?.trim() || fallbackLabel,
    college: profile?.college?.trim() || "",
    isAnonymous: false,
    isSelf: userId === viewerId,
  };
}

function maskUserKey(userId: string): string {
  // Opaque UI key so anonymous user UUIDs are not exposed in public board arrays
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return `u-${hash.toString(36)}`;
}

export async function getLeaderboardsData(params: LeaderboardFilterParams): Promise<{
  interviewees: LeaderboardIntervieweeEntry[];
  interviewers: LeaderboardInterviewerEntry[];
  colleges: string[];
}> {
  const admin = createAdminClient();
  const period = params.period === "week" ? "week" : "month";
  const domain = params.domain ?? "All";
  const mode = params.mode ?? "All";
  const collegeFilter = params.college?.trim() || "All";

  const cutoffMs =
    Date.now() - (period === "week" ? 7 : 30) * 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(cutoffMs).toISOString();

  const [
    { data: reportsData },
    { data: profilesData },
    { data: ratingsData },
  ] = await Promise.all([
    admin
      .from("interview_reports")
      .select(
        "session_id, session_mode, p1_id, p2_id, domain, level, readiness_score, meets_min_questions, created_at",
      )
      .gte("created_at", cutoffIso)
      .order("created_at", { ascending: true }),
    admin
      .from("profiles")
      .select("id, full_name, college, hide_leaderboard_name, is_suspended"),
    admin.from("interviewer_ratings").select("session_id, p2_id, stars"),
  ]);

  const allProfiles = (profilesData ?? []) as ProfileLiteRow[];
  const profileMap = new Map<string, ProfileLiteRow>(
    allProfiles.map((p) => [p.id, p]),
  );

  // Only list colleges of users who have not hidden their leaderboard identity
  const collegeSet = new Set<string>();
  for (const p of allProfiles) {
    if (!p.is_suspended && !p.hide_leaderboard_name && p.college?.trim()) {
      collegeSet.add(p.college.trim());
    }
  }
  const colleges = Array.from(collegeSet).sort((a, b) => a.localeCompare(b));

  const rawReports = (reportsData ?? []) as ReportRow[];
  const filteredDomainReports = rawReports.filter((r) => {
    if (domain !== "All" && r.domain !== domain) return false;
    const p1Suspended = profileMap.get(r.p1_id)?.is_suspended;
    const p2Suspended = r.p2_id
      ? profileMap.get(r.p2_id)?.is_suspended
      : false;
    return !p1Suspended && !p2Suspended;
  });

  // Deduplicate same (P1, P2) human pair to once per ISO week across BOTH leaderboards.
  const seenPeerPairs = new Set<string>();
  const dedupedReports: ReportRow[] = [];

  for (const r of filteredDomainReports) {
    if (r.session_mode === "peer" && r.p2_id) {
      const pairKey = `${r.p1_id}:${r.p2_id}:${getIsoWeekKey(r.created_at)}`;
      if (seenPeerPairs.has(pairKey)) {
        continue;
      }
      seenPeerPairs.add(pairKey);
    }
    dedupedReports.push(r);
  }

  // --------------------------------------------------------------------------
  // 1. TOP INTERVIEWEES (Last 10 scores, Medium x1.25, Hard x1.5, cap 100, min 5)
  // --------------------------------------------------------------------------
  const intervieweeBuckets = new Map<string, ReportRow[]>();
  for (const r of dedupedReports) {
    if (!r.meets_min_questions) continue;
    if (mode !== "All" && r.session_mode !== mode) continue;

    const p1Profile = profileMap.get(r.p1_id);
    if (collegeFilter !== "All") {
      // Never disclose a hidden student's college through filtering
      if (
        p1Profile?.hide_leaderboard_name ||
        p1Profile?.college?.trim() !== collegeFilter
      ) {
        continue;
      }
    }

    const list = intervieweeBuckets.get(r.p1_id) ?? [];
    list.push(r);
    intervieweeBuckets.set(r.p1_id, list);
  }

  const interviewees: LeaderboardIntervieweeEntry[] = [];
  for (const [userId, sessions] of intervieweeBuckets.entries()) {
    if (sessions.length < 5) continue;

    // Sort newest-first to take last 10 qualifying sessions
    const last10 = [...sessions]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 10);

    let weightedSum = 0;
    let rawSum = 0;
    for (const s of last10) {
      const mult = LEVEL_WEIGHT[s.level] ?? 1;
      const weightedScore = Math.min(100, s.readiness_score * mult);
      weightedSum += weightedScore;
      rawSum += s.readiness_score;
    }

    const weightedAvg = Math.min(100, roundOneDecimal(weightedSum / last10.length));
    const rawAvg = roundOneDecimal(rawSum / last10.length);
    const identity = sanitizeIdentity(
      profileMap.get(userId),
      params.viewerId,
      "Student",
      userId,
    );

    interviewees.push({
      rank: 0,
      userKey: maskUserKey(userId),
      displayName: identity.displayName,
      college: identity.college,
      isAnonymous: identity.isAnonymous,
      isSelf: identity.isSelf,
      weightedAverage: weightedAvg,
      rawAverage: rawAvg,
      qualifyingCount: last10.length,
      windowSessionsCount: sessions.length,
    });
  }

  interviewees.sort((a, b) => {
    if (b.weightedAverage !== a.weightedAverage) {
      return b.weightedAverage - a.weightedAverage;
    }
    return b.windowSessionsCount - a.windowSessionsCount;
  });
  interviewees.forEach((entry, index) => {
    entry.rank = index + 1;
  });

  // --------------------------------------------------------------------------
  // 2. TOP INTERVIEWERS (60% rating, 30% AI agreement, 10% sessions full@20, min 5 rated)
  // --------------------------------------------------------------------------
  const peerReports = dedupedReports.filter(
    (r): r is ReportRow & { p2_id: string } =>
      r.session_mode === "peer" && Boolean(r.p2_id),
  );

  const ratingBySessionId = new Map<string, RatingRow>(
    ((ratingsData ?? []) as RatingRow[]).map((rt) => [rt.session_id, rt]),
  );

  const peerSessionIds = peerReports.map((r) => r.session_id);
  const { data: questionsCompareData } = peerSessionIds.length
    ? await admin
        .from("session_questions")
        .select("session_id, mark, ai_mark")
        .in("session_id", peerSessionIds)
    : { data: [] };

  const aiCompareBySession = new Map<
    string,
    { agree: number; total: number }
  >();
  for (const q of (questionsCompareData ?? []) as QuestionCompareRow[]) {
    if (!q.mark || !q.ai_mark) continue;
    const prev = aiCompareBySession.get(q.session_id) ?? { agree: 0, total: 0 };
    prev.total += 1;
    if (q.mark === q.ai_mark) prev.agree += 1;
    aiCompareBySession.set(q.session_id, prev);
  }

  const interviewerBuckets = new Map<string, Array<ReportRow & { p2_id: string }>>();
  for (const r of peerReports) {
    const p2Profile = profileMap.get(r.p2_id);
    if (collegeFilter !== "All") {
      if (
        p2Profile?.hide_leaderboard_name ||
        p2Profile?.college?.trim() !== collegeFilter
      ) {
        continue;
      }
    }

    const list = interviewerBuckets.get(r.p2_id) ?? [];
    list.push(r);
    interviewerBuckets.set(r.p2_id, list);
  }

  const interviewers: LeaderboardInterviewerEntry[] = [];
  for (const [p2Id, sessions] of interviewerBuckets.entries()) {
    const rated = sessions
      .map((s) => ratingBySessionId.get(s.session_id))
      .filter((rt): rt is RatingRow => Boolean(rt));

    if (rated.length < 5) continue;

    const avgRating =
      rated.reduce((sum, rt) => sum + rt.stars, 0) / rated.length;
    const ratingPct = (avgRating / 5) * 100;

    let agreeTotal = 0;
    let comparableTotal = 0;
    for (const s of sessions) {
      const comp = aiCompareBySession.get(s.session_id);
      if (comp) {
        agreeTotal += comp.agree;
        comparableTotal += comp.total;
      }
    }
    const aiAgreementPct =
      comparableTotal > 0 ? (agreeTotal / comparableTotal) * 100 : 0;

    const sessionsPct = Math.min(1, sessions.length / 20) * 100;
    const compositeScore = roundOneDecimal(
      0.6 * ratingPct + 0.3 * aiAgreementPct + 0.1 * sessionsPct,
    );

    const identity = sanitizeIdentity(
      profileMap.get(p2Id),
      params.viewerId,
      "Interviewer",
      p2Id,
    );

    interviewers.push({
      rank: 0,
      userKey: maskUserKey(p2Id),
      displayName: identity.displayName,
      college: identity.college,
      isAnonymous: identity.isAnonymous,
      isSelf: identity.isSelf,
      compositeScore,
      avgRating: roundOneDecimal(avgRating),
      ratingPct: roundOneDecimal(ratingPct),
      aiAgreementPct: roundOneDecimal(aiAgreementPct),
      sessionsPct: roundOneDecimal(sessionsPct),
      ratedSessionsCount: rated.length,
      totalSessionsCount: sessions.length,
    });
  }

  interviewers.sort((a, b) => {
    if (b.compositeScore !== a.compositeScore) {
      return b.compositeScore - a.compositeScore;
    }
    return b.ratedSessionsCount - a.ratedSessionsCount;
  });
  interviewers.forEach((entry, index) => {
    entry.rank = index + 1;
  });

  return {
    interviewees,
    interviewers,
    colleges,
  };
}

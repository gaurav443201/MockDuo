import { NextResponse, type NextRequest } from "next/server";
import { requireAdminUser } from "@/lib/auth/admin-server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createAdminClient();
  const [{ data: users, error }, { data: reports }] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id, email, full_name, college, year, hide_leaderboard_name, is_admin, is_suspended, created_at",
      )
      .order("created_at", { ascending: false }),
    admin.from("interview_reports").select("p1_id, p2_id"),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const p1Counts = new Map<string, number>();
  const p2Counts = new Map<string, number>();
  for (const r of reports ?? []) {
    p1Counts.set(r.p1_id, (p1Counts.get(r.p1_id) ?? 0) + 1);
    if (r.p2_id) {
      p2Counts.set(r.p2_id, (p2Counts.get(r.p2_id) ?? 0) + 1);
    }
  }

  const enriched = (users ?? []).map((u) => ({
    ...u,
    interviewee_count: p1Counts.get(u.id) ?? 0,
    interviewer_count: p2Counts.get(u.id) ?? 0,
  }));

  return NextResponse.json({ users: enriched });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    userId?: string;
    isSuspended?: boolean;
  } | null;

  const targetUserId = body?.userId?.trim();
  if (!targetUserId || typeof body?.isSuspended !== "boolean") {
    return NextResponse.json(
      { error: "Missing userId or isSuspended boolean." },
      { status: 400 },
    );
  }

  if (targetUserId === auth.userId) {
    return NextResponse.json(
      { error: "You cannot suspend your own admin account." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ is_suspended: body.isSuspended })
    .eq("id", targetUserId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

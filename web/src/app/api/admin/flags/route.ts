import { NextResponse, type NextRequest } from "next/server";
import { requireAdminUser } from "@/lib/auth/admin-server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createAdminClient();
  const { data: flags, error } = await admin
    .from("mark_flags")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sessionIds = (flags ?? []).map((f) => f.session_id);
  const userIds = Array.from(
    new Set((flags ?? []).flatMap((f) => [f.p1_id, f.p2_id])),
  );

  const [{ data: profiles }, { data: questions }] = await Promise.all([
    userIds.length
      ? admin
          .from("profiles")
          .select("id, full_name, email")
          .in("id", userIds)
      : Promise.resolve({ data: [] }),
    sessionIds.length
      ? admin
          .from("session_questions")
          .select(
            "id, session_id, question_order, prompt, model_answer_snapshot, p1_transcript, mark, ai_mark",
          )
          .in("session_id", sessionIds)
          .order("question_order", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const nameMap = new Map(
    (profiles ?? []).map((p) => [
      p.id,
      p.full_name?.trim() || p.email || p.id.slice(0, 8),
    ]),
  );

  const questionsBySession = new Map<string, typeof questions>();
  for (const q of questions ?? []) {
    const arr = questionsBySession.get(q.session_id) ?? [];
    arr.push(q);
    questionsBySession.set(q.session_id, arr);
  }

  const enriched = (flags ?? []).map((f) => ({
    ...f,
    p1_name: nameMap.get(f.p1_id) || "Interviewee",
    p2_name: nameMap.get(f.p2_id) || "Interviewer",
    questions: questionsBySession.get(f.session_id) ?? [],
  }));

  return NextResponse.json({ flags: enriched });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    flagId?: string;
    status?: "open" | "reviewed" | "dismissed";
    adminNote?: string;
  } | null;

  const flagId = body?.flagId?.trim();
  const status = body?.status;

  if (
    !flagId ||
    !status ||
    !["open", "reviewed", "dismissed"].includes(status)
  ) {
    return NextResponse.json(
      { error: "Missing valid flagId or status." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("mark_flags")
    .update({
      status,
      admin_note: (body?.adminNote ?? "").trim().slice(0, 1000),
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", flagId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

import { NextResponse, type NextRequest } from "next/server";
import { requireAdminUser } from "@/lib/auth/admin-server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DOMAINS,
  LEVELS,
  type Domain,
  type Level,
  type QuestionType,
} from "@/types/database";

export async function GET(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const domain = request.nextUrl.searchParams.get("domain");
  const level = request.nextUrl.searchParams.get("level");
  const admin = createAdminClient();

  let query = admin
    .from("questions")
    .select("id, domain, level, topic, type, prompt, created_at")
    .order("domain", { ascending: true })
    .order("level", { ascending: true })
    .order("created_at", { ascending: false });

  if (domain && domain !== "All" && DOMAINS.includes(domain as Domain)) {
    query = query.eq("domain", domain);
  }
  if (level && level !== "All" && LEVELS.includes(level as Level)) {
    query = query.eq("level", level);
  }

  const { data: questions, error: qErr } = await query;
  if (qErr) {
    return NextResponse.json({ error: qErr.message }, { status: 500 });
  }

  const ids = (questions ?? []).map((q) => q.id);
  const { data: secrets } = ids.length
    ? await admin
        .from("question_secrets")
        .select("question_id, model_answer, hints")
        .in("question_id", ids)
    : { data: [] };

  const secretMap = new Map(
    (secrets ?? []).map((s) => [s.question_id, s]),
  );

  const combined = (questions ?? []).map((q) => {
    const s = secretMap.get(q.id);
    return {
      ...q,
      model_answer: s?.model_answer ?? "",
      hints: (s?.hints as string[]) ?? [],
    };
  });

  return NextResponse.json({ questions: combined });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    domain?: Domain;
    level?: Level;
    topic?: string;
    type?: QuestionType;
    prompt?: string;
    modelAnswer?: string;
    hints?: string[];
  } | null;

  const domain = body?.domain;
  const level = body?.level;
  const topic = body?.topic?.trim() ?? "";
  const type: QuestionType = body?.type === "code" ? "code" : "spoken";
  const prompt = body?.prompt?.trim() ?? "";
  const modelAnswer = body?.modelAnswer?.trim() ?? "";
  const hints = Array.isArray(body?.hints)
    ? body.hints.map((h) => String(h).trim()).filter(Boolean)
    : [];

  if (!domain || !DOMAINS.includes(domain)) {
    return NextResponse.json({ error: "Invalid domain." }, { status: 400 });
  }
  if (!level || !LEVELS.includes(level)) {
    return NextResponse.json({ error: "Invalid level." }, { status: 400 });
  }
  if (topic.length < 2 || prompt.length < 8 || modelAnswer.length < 5) {
    return NextResponse.json(
      { error: "Topic, prompt, and model answer are required." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: qRow, error: qErr } = await admin
    .from("questions")
    .insert({ domain, level, topic, type, prompt })
    .select("*")
    .single();

  if (qErr || !qRow) {
    return NextResponse.json(
      { error: qErr?.message || "Could not create question." },
      { status: 500 },
    );
  }

  const { error: sErr } = await admin.from("question_secrets").upsert({
    question_id: qRow.id,
    model_answer: modelAnswer,
    hints,
  });

  if (sErr) {
    return NextResponse.json({ error: sErr.message }, { status: 500 });
  }

  return NextResponse.json({
    question: { ...qRow, model_answer: modelAnswer, hints },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    domain?: Domain;
    level?: Level;
    topic?: string;
    type?: QuestionType;
    prompt?: string;
    modelAnswer?: string;
    hints?: string[];
  } | null;

  const id = body?.id?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing question id." }, { status: 400 });
  }

  const qPatch: Record<string, string> = {};
  if (body?.domain && DOMAINS.includes(body.domain)) qPatch.domain = body.domain;
  if (body?.level && LEVELS.includes(body.level)) qPatch.level = body.level;
  if (body?.topic?.trim()) qPatch.topic = body.topic.trim();
  if (body?.type === "code" || body?.type === "spoken") qPatch.type = body.type;
  if (body?.prompt?.trim()) qPatch.prompt = body.prompt.trim();

  const admin = createAdminClient();
  if (Object.keys(qPatch).length > 0) {
    const { error } = await admin.from("questions").update(qPatch).eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  if (typeof body?.modelAnswer === "string" || Array.isArray(body?.hints)) {
    const { data: existingSecret } = await admin
      .from("question_secrets")
      .select("model_answer, hints")
      .eq("question_id", id)
      .maybeSingle();

    const { error: sErr } = await admin.from("question_secrets").upsert({
      question_id: id,
      model_answer:
        typeof body?.modelAnswer === "string"
          ? body.modelAnswer.trim()
          : existingSecret?.model_answer ?? "",
      hints: Array.isArray(body?.hints)
        ? body.hints.map((h) => String(h).trim()).filter(Boolean)
        : existingSecret?.hints ?? [],
    });

    if (sErr) {
      return NextResponse.json({ error: sErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing question id." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin.from("questions").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

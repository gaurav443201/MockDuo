import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadRedactedResumeForUser } from "@/lib/interview/resume-server";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await loadRedactedResumeForUser(user.id);
    return NextResponse.json({
      hasResume: result.hasResume,
      readable: Boolean(result.redactedText),
      warning: result.warning,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not check resume PDF text.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserAiUsageToday } from "@/lib/ai/openai-server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usage = await getUserAiUsageToday(user.id);
    return NextResponse.json(usage);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load AI usage.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/dashboard";
  }
  return rawNext;
}

function getPublicOrigin(request: NextRequest, fallbackOrigin: string): string {
  if (process.env.NODE_ENV === "development") {
    return fallbackOrigin;
  }

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";

  if (forwardedHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(forwardedHost)) {
    const proto = forwardedProto === "http" ? "http" : "https";
    return `${proto}://${forwardedHost}`;
  }

  const hostHeader = request.headers.get("host")?.trim();
  const isInternalFallback =
    fallbackOrigin.includes("localhost") ||
    fallbackOrigin.includes("127.0.0.1") ||
    fallbackOrigin.includes("0.0.0.0");

  if (
    isInternalFallback &&
    hostHeader &&
    /^[a-zA-Z0-9.-]+(:\d+)?$/.test(hostHeader) &&
    !hostHeader.startsWith("localhost") &&
    !hostHeader.startsWith("127.0.0.1") &&
    !hostHeader.startsWith("0.0.0.0")
  ) {
    return `https://${hostHeader}`;
  }

  return fallbackOrigin;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin: requestOrigin } = new URL(request.url);
  const origin = getPublicOrigin(request, requestOrigin);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextPath = getSafeNextPath(searchParams.get("next"));

  if (!getSupabaseEnv().isConfigured) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent(
      "That verification or reset link is invalid or has expired. Please try again.",
    )}`,
  );
}

import { NextResponse, type NextRequest } from "next/server";
import { checkDemoSlug, demoSignInUrl } from "@/lib/demo";

// /demo/<role> opens that demo account's dashboard in one click (D50: DEMO_MODE + allowlist only).
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const check = checkDemoSlug((await params).slug);
  const to = check.ok ? await demoSignInUrl(check.userId, check.home) : `/demo?demo=${check.reason}`;
  return NextResponse.redirect(new URL(to, request.url));
}

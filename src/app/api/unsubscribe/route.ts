import { NextResponse } from "next/server";
import {
  applyMarketingUnsubscribe,
  normalizeEmail,
  verifyUnsubscribeToken,
} from "@/lib/email/unsubscribe";

export const runtime = "nodejs";

async function readCredentials(request: Request): Promise<{ email: string; token: string }> {
  const url = new URL(request.url);
  let email = url.searchParams.get("email") ?? "";
  let token = url.searchParams.get("token") ?? "";

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as
        | { email?: unknown; token?: unknown }
        | null;
      if (typeof body?.email === "string") email = body.email;
      if (typeof body?.token === "string") token = body.token;
    } else {
      const form = await request.formData().catch(() => null);
      const formEmail = form?.get("email");
      const formToken = form?.get("token");
      if (typeof formEmail === "string") email = formEmail;
      if (typeof formToken === "string") token = formToken;
    }
  }

  return { email: normalizeEmail(email), token: token.trim() };
}

async function handle(request: Request) {
  const { email, token } = await readCredentials(request);
  if (!email || !token || !verifyUnsubscribeToken(email, token)) {
    return NextResponse.json({ error: "This unsubscribe link is invalid." }, { status: 400 });
  }
  const result = await applyMarketingUnsubscribe(email);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  if (request.method === "POST" && (request.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded")) {
    return new NextResponse(null, { status: 200 });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

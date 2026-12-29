import { NextResponse, type NextRequest } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { sendBillingReminders } from "@/lib/billing/reminders";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!isCronBearerAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }
  try {
    const counts = await sendBillingReminders(client);
    return NextResponse.json({ ok: true, ...counts });
  } catch (err) {
    console.error("[billing] reminder job failed", err);
    return NextResponse.json({ error: "Reminder job failed." }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("run") !== "true") {
    return NextResponse.json({
      ok: true,
      message: "POST or GET ?run=true with cron Bearer secret to send billing reminders",
    });
  }
  return POST(request);
}

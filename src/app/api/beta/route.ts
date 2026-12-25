import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  betaFailureKey,
  challengeRequired,
  noteChallengeFailure,
  verifyFormChallenge,
} from "@/lib/auth/challenge";
import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";
import {
  findApplicationByEmail,
  issueCompletionInvite,
  lookupAccountByEmail,
} from "@/lib/auth/beta-completion";
import {
  isBetaHoneypotTriggered,
  parseBetaApplication,
} from "@/lib/marketing/beta";
import { tryCreateServiceClient } from "@/lib/supabase";
import { recordLegalAcceptance } from "@/lib/legal/acceptance";
import { userAgentFromHeaders } from "@/lib/legal/request-meta";
import { sendAccountExistsEmail } from "@/lib/email/messages";

export const runtime = "nodejs";

async function insertBetaApplication(
  client: SupabaseClient,
  row: Record<string, unknown>
): Promise<{ data: { id: string } | null; error: { message: string; code?: string } | null }> {
  const untyped = client as unknown as {
    from: (table: string) => {
      insert: (values: Record<string, unknown>) => {
        select: (columns: string) => {
          maybeSingle: () => PromiseLike<{
            data: { id: string } | null;
            error: { message: string; code?: string } | null;
          }>;
        };
      };
    };
  };
  return untyped.from("beta_applications").insert(row).select("id").maybeSingle();
}

export async function POST(request: Request) {
  if (
    !allowRateLimitedRequest(`beta:${clientIpFromRequest(request)}`, {
      limit: 8,
      windowMs: 60_000,
    })
  ) {
    return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (isBetaHoneypotTriggered(body)) {
    return NextResponse.json({ ok: true, alreadyJoined: false });
  }

  const failKey = betaFailureKey(request);
  const parsedBody = body as { humanAck?: unknown; turnstileToken?: unknown };
  const challengeOk = await verifyFormChallenge({
    required: challengeRequired(failKey),
    humanAck: parsedBody.humanAck,
    turnstileToken: parsedBody.turnstileToken,
    ip: clientIpFromRequest(request),
  });
  if (!challengeOk) {
    return NextResponse.json(
      {
        error: "Please confirm you are sending this request as a person.",
        challengeRequired: true,
      },
      { status: 401 }
    );
  }

  const parsed = parseBetaApplication(body);
  if (!parsed.ok) {
    noteChallengeFailure(failKey);
    return NextResponse.json(
      { error: parsed.error, challengeRequired: challengeRequired(failKey) },
      { status: 400 }
    );
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: "Beta registration is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  const { data } = parsed;
  const existingAccount = await lookupAccountByEmail(data.email, client);
  if (existingAccount) {
    await sendAccountExistsEmail({
      email: data.email,
      name: data.preferredName || existingAccount.username,
    });
    return NextResponse.json({ ok: true, alreadyJoined: true, accountExists: true });
  }

  const existingApplication = await findApplicationByEmail(data.email, client);
  if (existingApplication) {
    if (existingApplication.status === "completed" || existingApplication.beta_access_id) {
      await sendAccountExistsEmail({
        email: data.email,
        name: data.preferredName || existingApplication.preferred_name,
      });
      return NextResponse.json({ ok: true, alreadyJoined: true, accountExists: true });
    }
    if (existingApplication.status === "declined" || existingApplication.status === "withdrawn") {
      return NextResponse.json(
        { error: "This beta request is no longer open. Contact support if you need help." },
        { status: 403 }
      );
    }
    const resent = await issueCompletionInvite({ application: existingApplication, client });
    if (!resent.ok) {
      return NextResponse.json({ error: resent.error }, { status: 503 });
    }
    return NextResponse.json({ ok: true, alreadyJoined: true, resent: true });
  }

  const inserted = await insertBetaApplication(client, {
    email: data.email,
    preferred_name: data.preferredName,
    primary_platform: data.primaryPlatform,
    country: data.country,
    role: data.role,
    xg_experience: data.xgExperience,
    weekly_research_time: data.weeklyResearchTime,
    current_tools: data.currentTools,
    markets_of_interest: data.marketsOfInterest,
    leagues_of_interest: data.leaguesOfInterest,
    willingness_to_pay: data.willingnessToPay,
    preferred_billing: data.preferredBilling,
    feedback_willingness: data.feedbackWillingness,
    heard_from: data.heardFrom,
    age_confirmed: true,
    research_ack: true,
    privacy_ack: true,
    terms_ack: true,
    terms_version: data.termsVersion,
    marketing_opt_in: data.marketingOptIn,
    privacy_notice_version: data.privacyNoticeVersion,
    source: "beta",
    status: "pending",
  });

  if (inserted.error) {
    if (inserted.error.code === "23505" || /duplicate|unique/i.test(inserted.error.message)) {
      const raced = await findApplicationByEmail(data.email, client);
      if (raced) {
        const resent = await issueCompletionInvite({ application: raced, client });
        if (!resent.ok) {
          return NextResponse.json({ error: resent.error }, { status: 503 });
        }
        return NextResponse.json({ ok: true, alreadyJoined: true, resent: true });
      }
      return NextResponse.json({ ok: true, alreadyJoined: true });
    }
    console.error("[beta] insert failed", inserted.error.message);
    return NextResponse.json(
      { error: "Unable to save your beta request. Please try again." },
      { status: 500 }
    );
  }

  const recorded = await recordLegalAcceptance({
    email: data.email,
    eventType: "beta_apply",
    ip: clientIpFromRequest(request),
    userAgent: userAgentFromHeaders(request.headers),
  });
  if (!recorded.ok) {
    return NextResponse.json(
      { error: "Unable to record Terms acceptance. Please try again." },
      { status: 503 }
    );
  }

  const applicationId = inserted.data?.id;
  if (!applicationId) {
    const created = await findApplicationByEmail(data.email, client);
    if (!created) {
      return NextResponse.json(
        { error: "Unable to save your beta request. Please try again." },
        { status: 500 }
      );
    }
    const invited = await issueCompletionInvite({ application: created, client });
    if (!invited.ok) {
      return NextResponse.json({ error: invited.error }, { status: 503 });
    }
    return NextResponse.json({ ok: true, alreadyJoined: false });
  }

  const invited = await issueCompletionInvite({
    application: {
      id: applicationId,
      email: data.email,
      preferred_name: data.preferredName,
      status: "pending",
    },
    client,
  });
  if (!invited.ok) {
    return NextResponse.json({ error: invited.error }, { status: 503 });
  }

  return NextResponse.json({ ok: true, alreadyJoined: false });
}

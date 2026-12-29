"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState, type ReactNode } from "react";
import { TurnstileField } from "@/components/auth/TurnstileField";
import {
  BETA_BILLING,
  BETA_COUNTRIES,
  BETA_FEEDBACK,
  BETA_HEARD_FROM,
  BETA_LEAGUES,
  BETA_MARKETS,
  BETA_PLATFORMS,
  BETA_ROLES,
  BETA_TOOLS,
  BETA_WEEKLY_TIME,
  BETA_WTP,
  BETA_XG_EXPERIENCE,
} from "@/lib/marketing/beta";
import { CONTACT_EMAIL } from "@/lib/marketing/copy";

const fieldClass =
  "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function FieldLabel({
  htmlFor,
  children,
  optional = false,
}: {
  htmlFor: string;
  children: ReactNode;
  optional?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-foreground">
      {children}
      {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
    </label>
  );
}

function FormField({
  htmlFor,
  label,
  optional = false,
  children,
}: {
  htmlFor: string;
  label: ReactNode;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-w-0 flex-col">
      <FieldLabel htmlFor={htmlFor} optional={optional}>
        {label}
      </FieldLabel>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

function CheckboxGroup({
  legend,
  options,
  values,
  onChange,
}: {
  legend: string;
  options: readonly { id: string; label: string }[];
  values: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-foreground">
        {legend} <span className="font-normal text-muted">(optional)</span>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.id} className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1"
              checked={values.includes(option.id)}
              onChange={() => onChange(toggleValue(values, option.id))}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function BetaApplicationForm() {
  const [email, setEmail] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [primaryPlatform, setPrimaryPlatform] = useState("");
  const [country, setCountry] = useState("");
  const [role, setRole] = useState("");
  const [xgExperience, setXgExperience] = useState("");
  const [weeklyResearchTime, setWeeklyResearchTime] = useState("");
  const [currentTools, setCurrentTools] = useState<string[]>([]);
  const [marketsOfInterest, setMarketsOfInterest] = useState<string[]>([]);
  const [leaguesOfInterest, setLeaguesOfInterest] = useState<string[]>([]);
  const [willingnessToPay, setWillingnessToPay] = useState("");
  const [preferredBilling, setPreferredBilling] = useState("");
  const [feedbackWillingness, setFeedbackWillingness] = useState("");
  const [heardFrom, setHeardFrom] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [researchAck, setResearchAck] = useState(false);
  const [privacyAck, setPrivacyAck] = useState(false);
  const [termsAck, setTermsAck] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [alreadyJoined, setAlreadyJoined] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeRequired, setChallengeRequired] = useState(
    Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim())
  );
  const [humanAck, setHumanAck] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  const canSubmit = useMemo(
    () => Boolean(email.trim()) && ageConfirmed && researchAck && privacyAck && termsAck,
    [email, ageConfirmed, researchAck, privacyAck, termsAck]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!ageConfirmed || !researchAck || !privacyAck || !termsAck) {
      setError("Please complete the required confirmations before continuing.");
      return;
    }

    setStatus("loading");
    try {
      const response = await fetch("/api/beta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          preferredName: preferredName || undefined,
          primaryPlatform: primaryPlatform || undefined,
          country: country || undefined,
          role: role || undefined,
          xgExperience: xgExperience || undefined,
          weeklyResearchTime: weeklyResearchTime || undefined,
          currentTools,
          marketsOfInterest,
          leaguesOfInterest,
          willingnessToPay: willingnessToPay || undefined,
          preferredBilling: preferredBilling || undefined,
          feedbackWillingness: feedbackWillingness || undefined,
          heardFrom: heardFrom || undefined,
          ageConfirmed,
          researchAck,
          privacyAck,
          termsAck,
          marketingOptIn,
          companyWebsite,
          humanAck,
          turnstileToken,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | {
            error?: string;
            alreadyJoined?: boolean;
            accountExists?: boolean;
            resent?: boolean;
            challengeRequired?: boolean;
          }
        | null;
      if (!response.ok) {
        setStatus("error");
        if (data?.challengeRequired) setChallengeRequired(true);
        setError(data?.error ?? "Unable to submit. Please try again.");
        return;
      }
      setAlreadyJoined(Boolean(data?.alreadyJoined));
      setAccountExists(Boolean(data?.accountExists));
      setStatus("success");
    } catch {
      setStatus("error");
      setError("Unable to submit. Please try again.");
    }
  }

  if (status === "success") {
    return (
      <div className="glass-surface rounded-2xl p-6 sm:p-8">
        <h2 className="text-2xl font-bold text-foreground">
          {accountExists
            ? "You already have an account"
            : alreadyJoined
              ? "Check your email"
              : "Check your email"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {accountExists ? (
            <>
              An account already exists for{" "}
              <span className="font-semibold text-foreground">{email.trim().toLowerCase()}</span>.
              Sign in to open the research tools.
            </>
          ) : (
            <>
              We sent a link to{" "}
              <span className="font-semibold text-foreground">{email.trim().toLowerCase()}</span> so
              you can finish creating your username and password. After that you can open the app.
            </>
          )}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          You can ask us to access, correct, or delete your request at{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <p className="mt-5 text-sm text-muted">
          Already finished setup?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div hidden aria-hidden="true">
        <label htmlFor="companyWebsite">Company website</label>
        <input
          id="companyWebsite"
          tabIndex={-1}
          autoComplete="off"
          value={companyWebsite}
          onChange={(e) => setCompanyWebsite(e.target.value)}
        />
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-foreground">Invite details</h2>
          <p className="mt-1 text-sm text-muted">
            Email is required so we can send your completion link. Everything else in this section is optional.
          </p>
        </div>
        <div>
          <FieldLabel htmlFor="beta-email">Email address</FieldLabel>
          <input
            id="beta-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField htmlFor="beta-name" label="Preferred name or handle" optional>
            <input
              id="beta-name"
              type="text"
              autoComplete="nickname"
              value={preferredName}
              onChange={(e) => setPreferredName(e.target.value)}
              className={fieldClass}
            />
          </FormField>
          <FormField htmlFor="beta-platform" label="Primary platform or device" optional>
            <select
              id="beta-platform"
              value={primaryPlatform}
              onChange={(e) => setPrimaryPlatform(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_PLATFORMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-glass-border bg-surface/40 p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold text-foreground">Help us shape the product</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Optional. These answers help us group testers, decide which features belong in Pulse,
            Edge, and Oracle, and set prices. They are not used to judge betting activity, and you
            can leave them blank.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField htmlFor="beta-country" label="Country or region" optional>
            <select
              id="beta-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_COUNTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-role" label="How you mainly use football research" optional>
            <select
              id="beta-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_ROLES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-xg" label="Experience with xG and models" optional>
            <select
              id="beta-xg"
              value={xgExperience}
              onChange={(e) => setXgExperience(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_XG_EXPERIENCE.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-time" label="Weekly time spent researching matches" optional>
            <select
              id="beta-time"
              value={weeklyResearchTime}
              onChange={(e) => setWeeklyResearchTime(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_WEEKLY_TIME.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <CheckboxGroup
          legend="Tools you use today"
          options={BETA_TOOLS}
          values={currentTools}
          onChange={setCurrentTools}
        />
        <CheckboxGroup
          legend="Markets you care about most"
          options={BETA_MARKETS}
          values={marketsOfInterest}
          onChange={setMarketsOfInterest}
        />
        <CheckboxGroup
          legend="Leagues you follow most"
          options={BETA_LEAGUES}
          values={leaguesOfInterest}
          onChange={setLeaguesOfInterest}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField htmlFor="beta-wtp" label="What a monthly plan could reasonably cost" optional>
            <select
              id="beta-wtp"
              value={willingnessToPay}
              onChange={(e) => setWillingnessToPay(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_WTP.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-billing" label="Preferred billing rhythm" optional>
            <select
              id="beta-billing"
              value={preferredBilling}
              onChange={(e) => setPreferredBilling(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_BILLING.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-feedback" label="How you would like to give beta feedback" optional>
            <select
              id="beta-feedback"
              value={feedbackWillingness}
              onChange={(e) => setFeedbackWillingness(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_FEEDBACK.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField htmlFor="beta-heard" label="How you heard about BeyondxG" optional>
            <select
              id="beta-heard"
              value={heardFrom}
              onChange={(e) => setHeardFrom(e.target.value)}
              className={fieldClass}
            >
              <option value="">Select if you want</option>
              {BETA_HEARD_FROM.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-glass-border bg-surface/50 p-4 text-sm">
        <p className="font-semibold text-foreground">Required confirmations</p>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={ageConfirmed}
            onChange={(e) => setAgeConfirmed(e.target.checked)}
            className="mt-1"
            required
          />
          <span>
            I confirm I am 18 years of age or older. This is an eligibility check, not a request for
            my date of birth.
          </span>
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={researchAck}
            onChange={(e) => setResearchAck(e.target.checked)}
            className="mt-1"
            required
          />
          <span>
            I understand this starts beta registration, and that BeyondxG is
            entertainment and research software, not betting advice. See the{" "}
            <Link href="/disclaimer" className="font-semibold text-primary underline">
              disclaimer
            </Link>
            .
          </span>
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={privacyAck}
            onChange={(e) => setPrivacyAck(e.target.checked)}
            className="mt-1"
            required
          />
          <span>
            I have read the{" "}
            <Link href="/privacy" className="font-semibold text-primary underline">
              privacy policy
            </Link>{" "}
            and understand how this beta request is used. This is not marketing consent.
          </span>
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={termsAck}
            onChange={(e) => setTermsAck(e.target.checked)}
            className="mt-1"
            required
          />
          <span>
            I agree to the{" "}
            <Link href="/terms" className="font-semibold text-primary underline">
              Terms of Use
            </Link>
            . I can{" "}
            <a
              href="/legal/download/terms"
              download="beyondxg-terms.html"
              className="font-semibold text-primary underline"
            >
              download a copy
            </a>{" "}
            to keep for my records.
          </span>
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
            className="mt-1"
          />
          <span>
            Optional: send me product updates beyond account and onboarding emails. I can
            withdraw this at any time.
          </span>
        </label>
      </section>

      <aside className="rounded-2xl border border-glass-border px-4 py-3 text-xs leading-relaxed text-muted">
        We collect only what we need to run the beta. Optional profile answers stay optional. We do
        not sell personal data, and we do not ask for betting spend. This form starts registration;
        the account is created after you open the email link. If GDPR or the Dutch AVG applies, you can request access, correction, deletion, or
        restriction, and you can complain to the Autoriteit Persoonsgegevens. Details are in the{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          privacy policy
        </Link>
        .
      </aside>

      {turnstileEnabled ? <TurnstileField onToken={setTurnstileToken} /> : null}

      {challengeRequired && !turnstileEnabled ? (
        <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={humanAck}
            onChange={(event) => setHumanAck(event.target.checked)}
            className="mt-1"
          />
          <span>Confirm you are sending this request as a person.</span>
        </label>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "loading" || !canSubmit}
        className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
      >
        {status === "loading" ? "Sending link" : "Continue to email verification"}
      </button>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { TurnstileField } from "@/components/auth/TurnstileField";
import { BrandLogo } from "@/components/BrandLogo";
import { safeInternalPath } from "@/lib/auth/safe-internal-path";
import { BRAND_TAGLINE } from "@/lib/brand";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [challengeRequired, setChallengeRequired] = useState(
    Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim())
  );
  const [humanAck, setHumanAck] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, humanAck, turnstileToken }),
      });

      const data = (await response.json().catch(() => null)) as
        | {
            error?: string;
            needsLegalAccept?: boolean;
            billingRedirect?: boolean;
            challengeRequired?: boolean;
          }
        | null;
      if (!response.ok) {
        if (data?.challengeRequired) setChallengeRequired(true);
        setError(data?.error ?? "Invalid username or password");
        return;
      }

      const destination = data?.billingRedirect
        ? "/billing#plans"
        : safeInternalPath(searchParams.get("next"), "/home");
      // Full load so the new session cookie is sent. Client navigation can reuse
      // logged-out prefetches of /home that middleware redirected back to /login.
      if (data?.needsLegalAccept) {
        window.location.replace(`/legal/accept?next=${encodeURIComponent(destination)}`);
        return;
      }
      window.location.replace(destination);
      return;
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const fieldClass =
    "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

  return (
    <div className="glass-surface relative w-full overflow-hidden rounded-[2rem] p-6 sm:p-8">
      <div className="text-center">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-2xl font-bold text-foreground">Welcome back</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {BRAND_TAGLINE}
        </p>
      </div>

      <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="username"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            Username or email
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={fieldClass}
          />
        </div>

        {turnstileEnabled ? <TurnstileField onToken={setTurnstileToken} /> : null}

        {challengeRequired && !turnstileEnabled ? (
          <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={humanAck}
              onChange={(event) => setHumanAck(event.target.checked)}
              className="mt-1"
            />
            <span>Confirm you are signing in as a person.</span>
          </label>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white transition disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950"
        >
          {isSubmitting ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        New here?{" "}
        <Link href="/beta" className="font-semibold text-primary hover:underline">
          Join Beta
        </Link>
      </p>
      <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
        Sign-in requires a separate agreement to the current{" "}
        <Link href="/terms" className="underline underline-offset-2">
          Terms of Use
        </Link>
        . See also{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          Privacy
        </Link>{" "}
        and the{" "}
        <Link href="/disclaimer" className="underline underline-offset-2">
          Disclaimer
        </Link>
        . Estimates are not betting advice. 18+.
      </p>
    </div>
  );
}

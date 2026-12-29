"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { TurnstileField } from "@/components/auth/TurnstileField";
import { BETA_COUNTRIES } from "@/lib/marketing/beta";

type CompleteRegistrationFormProps = {
  token: string;
  email: string;
  defaultUsername?: string;
  defaultCountry?: string;
};

export function CompleteRegistrationForm({
  token,
  email,
  defaultUsername = "",
  defaultCountry = "",
}: CompleteRegistrationFormProps) {
  const [username, setUsername] = useState(defaultUsername);
  const [fullName, setFullName] = useState("");
  const [country, setCountry] = useState(
    (BETA_COUNTRIES as readonly string[]).includes(defaultCountry) ? defaultCountry : ""
  );
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptDisclaimer, setAcceptDisclaimer] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [humanAck, setHumanAck] = useState(false);
  const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  const fieldClass =
    "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!acceptDisclaimer) {
      setError("Please confirm the Disclaimer before creating the account.");
      return;
    }

    setStatus("loading");
    try {
      const response = await fetch("/api/beta/complete", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username,
          fullName,
          country,
          phone: phone || undefined,
          password,
          acceptDisclaimer,
          turnstileToken,
          humanAck,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; redirectTo?: string }
        | null;
      if (!response.ok) {
        setStatus("error");
        setError(data?.error ?? "Unable to create the account. Please try again.");
        return;
      }
      window.location.replace(data?.redirectTo || "/home");
    } catch {
      setStatus("error");
      setError("Unable to create the account. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <p className="page-hero-eyebrow text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          Finish setup
        </p>
        <h1 className="mt-3 text-2xl font-bold text-foreground sm:text-3xl">Complete your account</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Choose a username and password. After this step you will be signed in and taken to the app.
        </p>
      </div>

      <div>
        <label htmlFor="complete-email" className="mb-1.5 block text-sm font-semibold">
          Email
        </label>
        <input
          id="complete-email"
          type="email"
          value={email}
          readOnly
          className={`${fieldClass} opacity-80`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="complete-username" className="mb-1.5 block text-sm font-semibold">
            Username
          </label>
          <input
            id="complete-username"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="complete-full-name" className="mb-1.5 block text-sm font-semibold">
            Full name
          </label>
          <input
            id="complete-full-name"
            required
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="complete-country" className="mb-1.5 block text-sm font-semibold">
            Country
          </label>
          <select
            id="complete-country"
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className={fieldClass}
          >
            <option value="">Select country</option>
            {BETA_COUNTRIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="complete-phone" className="mb-1.5 block text-sm font-semibold">
            Phone <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="complete-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="complete-password" className="mb-1.5 block text-sm font-semibold">
            Password
          </label>
          <input
            id="complete-password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="complete-confirm-password" className="mb-1.5 block text-sm font-semibold">
            Confirm password
          </label>
          <input
            id="complete-confirm-password"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={fieldClass}
          />
        </div>
      </div>

      <label className="flex gap-3 rounded-2xl border border-glass-border bg-surface/50 p-4 text-sm">
        <input
          type="checkbox"
          checked={acceptDisclaimer}
          onChange={(e) => setAcceptDisclaimer(e.target.checked)}
          className="mt-1"
        />
        <span>
          I understand the{" "}
          <Link href="/disclaimer" className="font-semibold text-primary underline">
            Disclaimer
          </Link>
          . BeyondxG is entertainment / research only and not betting advice.
        </span>
      </label>

      {turnstileEnabled ? <TurnstileField onToken={setTurnstileToken} /> : null}

      {!turnstileEnabled ? (
        <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={humanAck}
            onChange={(event) => setHumanAck(event.target.checked)}
            className="mt-1"
          />
          <span>Confirm you are creating this account as a person.</span>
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
        disabled={status === "loading"}
        className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
      >
        {status === "loading" ? "Creating account" : "Create account and open the app"}
      </button>
    </form>
  );
}

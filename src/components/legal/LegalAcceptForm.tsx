"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { TERMS_VERSION } from "@/lib/legal/versions";

export function LegalAcceptForm({ nextPath }: { nextPath: string }) {
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!ageConfirmed || !acceptTerms) {
      setError("Please confirm you are 18+ and agree to the current Terms of Use.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/legal/accept", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ageConfirmed, acceptTerms }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Unable to save your acceptance. Please try again.");
        return;
      }
      window.location.replace(nextPath);
    } catch {
      setError("Unable to save your acceptance. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        Access requires an explicit agreement to Terms version {TERMS_VERSION}. Read the{" "}
        <Link href="/terms" className="font-semibold text-primary underline">
          Terms of Use
        </Link>
        ,{" "}
        <Link href="/privacy" className="font-semibold text-primary underline">
          Privacy policy
        </Link>
        , and{" "}
        <a
          href="/legal/download/terms"
          download="beyondxg-terms.html"
          className="font-semibold text-primary underline"
        >
          download a copy
        </a>{" "}
        before you continue.
      </p>
      <label className="flex gap-3 text-sm">
        <input
          type="checkbox"
          checked={ageConfirmed}
          onChange={(event) => setAgeConfirmed(event.target.checked)}
          className="mt-1"
        />
        <span>I confirm I am 18 years of age or older, or the legal age in my country if higher.</span>
      </label>
      <label className="flex gap-3 text-sm">
        <input
          type="checkbox"
          checked={acceptTerms}
          onChange={(event) => setAcceptTerms(event.target.checked)}
          className="mt-1"
        />
        <span>
          I agree to the Terms of Use. I understand BeyondxG is research software, not a bookmaker
          and not betting advice.
        </span>
      </label>
      {error ? (
        <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950"
      >
        {busy ? "Saving…" : "Agree and continue"}
      </button>
    </form>
  );
}

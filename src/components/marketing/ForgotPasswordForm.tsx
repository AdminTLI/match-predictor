"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const fieldClass =
    "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage(null);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        setStatus("error");
        setMessage(data?.error ?? "Unable to send a reset email. Please try again.");
        return;
      }
      setStatus("success");
      setMessage(data?.message ?? "If an account exists for that email, we sent a reset link.");
    } catch {
      setStatus("error");
      setMessage("Unable to send a reset email. Please try again.");
    }
  }

  return (
    <div className="glass-surface rounded-[2rem] p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-foreground">Reset your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        Enter the email on your BeyondxG account. If it matches, we will send a reset link that
        expires in 1 hour.
      </p>

      {status === "success" ? (
        <p className="mt-6 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-foreground">
          {message}
        </p>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-foreground">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={fieldClass}
            />
          </div>
          {status === "error" && message ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={status === "loading"}
            className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white transition disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950"
          >
            {status === "loading" ? "Sending reset link..." : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

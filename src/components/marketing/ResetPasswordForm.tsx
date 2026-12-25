"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const fieldClass =
    "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setStatus("error");
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setStatus("error");
      setError("Password must be at least 8 characters.");
      return;
    }
    setStatus("loading");
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setStatus("error");
        setError(data?.error ?? "Unable to reset the password. Please try again.");
        return;
      }
      setStatus("success");
    } catch {
      setStatus("error");
      setError("Unable to reset the password. Please try again.");
    }
  }

  if (status === "success") {
    return (
      <div className="glass-surface rounded-[2rem] p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-foreground">Password updated</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Your password has been changed. Sign in with the new password to continue.
        </p>
        <Link
          href="/login"
          className="chromatic-cta mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-6 text-sm font-bold text-white dark:bg-white dark:text-slate-950"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="glass-surface rounded-[2rem] p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-foreground">Choose a new password</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        Use at least 8 characters. After this change, other signed-in sessions will be closed.
      </p>
      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-foreground">
            New password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-semibold text-foreground">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className={fieldClass}
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={status === "loading"}
          className="chromatic-cta w-full rounded-full bg-slate-950 py-3.5 text-sm font-bold text-white transition disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950"
        >
          {status === "loading" ? "Updating password..." : "Update password"}
        </button>
      </form>
    </div>
  );
}

"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { BETA_COUNTRIES } from "@/lib/marketing/beta";

type PublicProfile = {
  operator: boolean;
  canEdit: boolean;
  username: string;
  email: string | null;
  fullName: string | null;
  phone: string | null;
  country: string | null;
  marketingOptIn: boolean;
};

const fieldClass =
  "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

function StatusMessage({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: string;
}) {
  if (tone === "success") {
    return (
      <p
        role="status"
        className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
      >
        {children}
      </p>
    );
  }
  return (
    <p
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
    >
      {children}
    </p>
  );
}

export function ProfileClient() {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [detailsStatus, setDetailsStatus] = useState<"idle" | "loading">("idle");
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsSuccess, setDetailsSuccess] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailStatus, setEmailStatus] = useState<"idle" | "loading">("idle");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<"idle" | "loading">("idle");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const applyProfile = useCallback((next: PublicProfile) => {
    setProfile(next);
    setUsername(next.username);
    setFullName(next.fullName ?? "");
    setPhone(next.phone ?? "");
    setCountry(next.country ?? "");
    setMarketingOptIn(next.marketingOptIn);
    setEmail(next.email ?? "");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/profile", { credentials: "same-origin" });
      const json = (await res.json().catch(() => null)) as
        | (PublicProfile & { error?: string })
        | null;
      if (!res.ok || !json) {
        setLoadError(json?.error || "Unable to load profile");
        setProfile(null);
        return;
      }
      applyProfile(json);
    } catch {
      setLoadError("Unable to load profile");
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [applyProfile]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const countryOptions = useMemo(() => {
    const options = [...BETA_COUNTRIES] as string[];
    if (country && !options.includes(country)) {
      options.unshift(country);
    }
    return options;
  }, [country]);

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDetailsError(null);
    setDetailsSuccess(null);
    setDetailsStatus("loading");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          fullName,
          phone,
          country,
          marketingOptIn,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | { error?: string; profile?: PublicProfile }
        | null;
      if (!res.ok || !json?.profile) {
        setDetailsError(json?.error || "Unable to save profile details.");
        return;
      }
      applyProfile(json.profile);
      setDetailsSuccess("Profile details saved.");
      if (json.profile.username !== profile?.username) {
        window.location.reload();
        return;
      }
    } catch {
      setDetailsError("Unable to save profile details.");
    } finally {
      setDetailsStatus("idle");
    }
  }

  async function saveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailError(null);
    setEmailSuccess(null);
    setEmailStatus("loading");
    try {
      const res = await fetch("/api/profile/email", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, currentPassword: emailPassword }),
      });
      const json = (await res.json().catch(() => null)) as
        | { error?: string; profile?: PublicProfile }
        | null;
      if (!res.ok || !json?.profile) {
        setEmailError(json?.error || "Unable to update the email.");
        return;
      }
      applyProfile(json.profile);
      setEmailPassword("");
      setEmailSuccess("Check the new inbox and confirm the link. The current email stays until then.");
    } catch {
      setEmailError("Unable to update the email.");
    } finally {
      setEmailStatus("idle");
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    setPasswordStatus("loading");
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => null)) as
        | { error?: string; profile?: PublicProfile }
        | null;
      if (!res.ok) {
        setPasswordError(json?.error || "Unable to update the password.");
        return;
      }
      if (json?.profile) applyProfile(json.profile);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated. Other signed-in sessions were closed.");
    } catch {
      setPasswordError("Unable to update the password.");
    } finally {
      setPasswordStatus("idle");
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200/80 dark:bg-slate-800" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <StatusMessage tone="error">{loadError || "Unable to load profile"}</StatusMessage>
    );
  }

  if (!profile.canEdit) {
    return (
      <div className="space-y-4 rounded-2xl border border-glass-border bg-surface/60 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-foreground">Operator account</h2>
        <p className="text-sm leading-relaxed text-muted">
          Signed in as {profile.username}. This login is managed outside the app, so email,
          password, and profile details cannot be changed here.
        </p>
        <p className="text-sm text-muted">
          Use a provisioned member account to edit those settings, or manage billing from the{" "}
          <Link href="/billing" className="font-semibold text-primary hover:underline">
            Billing
          </Link>{" "}
          page when a member account is available.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <form
        className="space-y-5 rounded-2xl border border-glass-border bg-surface/40 p-5 sm:p-6"
        onSubmit={saveDetails}
      >
        <div>
          <h2 className="text-lg font-bold text-foreground">Account details</h2>
          <p className="mt-1 text-sm text-muted">
            Username, name, and contact details used on this account. Changing the username
            signs out other sessions.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-username" className="mb-1.5 block text-sm font-semibold">
              Username
            </label>
            <input
              id="profile-username"
              name="username"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="profile-full-name" className="mb-1.5 block text-sm font-semibold">
              Full name
            </label>
            <input
              id="profile-full-name"
              name="fullName"
              autoComplete="name"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="profile-country" className="mb-1.5 block text-sm font-semibold">
              Country
            </label>
            <select
              id="profile-country"
              name="country"
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              className={fieldClass}
            >
              <option value="">Select country</option>
              {countryOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="profile-phone" className="mb-1.5 block text-sm font-semibold">
              Phone <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="profile-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={fieldClass}
            />
          </div>
        </div>
        <label className="flex gap-3 rounded-2xl border border-glass-border bg-surface/50 p-4 text-sm">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(event) => setMarketingOptIn(event.target.checked)}
            className="mt-1"
          />
          <span>Send product updates and marketing emails to this account.</span>
        </label>
        {detailsError ? <StatusMessage tone="error">{detailsError}</StatusMessage> : null}
        {detailsSuccess ? <StatusMessage tone="success">{detailsSuccess}</StatusMessage> : null}
        <button
          type="submit"
          disabled={detailsStatus === "loading"}
          className="chromatic-cta inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
        >
          {detailsStatus === "loading" ? "Saving details..." : "Save details"}
        </button>
      </form>

      <form
        className="space-y-5 rounded-2xl border border-glass-border bg-surface/40 p-5 sm:p-6"
        onSubmit={saveEmail}
      >
        <div>
          <h2 className="text-lg font-bold text-foreground">Email</h2>
          <p className="mt-1 text-sm text-muted">
            Used to sign in and receive account emails. Enter your current password to change it.
          </p>
        </div>
        <div>
          <label htmlFor="profile-email" className="mb-1.5 block text-sm font-semibold">
            Email
          </label>
          <input
            id="profile-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="profile-email-password" className="mb-1.5 block text-sm font-semibold">
            Current password
          </label>
          <input
            id="profile-email-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            value={emailPassword}
            onChange={(event) => setEmailPassword(event.target.value)}
            className={fieldClass}
          />
        </div>
        {emailError ? <StatusMessage tone="error">{emailError}</StatusMessage> : null}
        {emailSuccess ? <StatusMessage tone="success">{emailSuccess}</StatusMessage> : null}
        <button
          type="submit"
          disabled={emailStatus === "loading"}
          className="chromatic-cta inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
        >
          {emailStatus === "loading" ? "Updating email..." : "Update email"}
        </button>
      </form>

      <form
        className="space-y-5 rounded-2xl border border-glass-border bg-surface/40 p-5 sm:p-6"
        onSubmit={savePassword}
      >
        <div>
          <h2 className="text-lg font-bold text-foreground">Password</h2>
          <p className="mt-1 text-sm text-muted">
            Use at least 8 characters. After this change, other signed-in sessions will be closed.
          </p>
        </div>
        <div>
          <label htmlFor="profile-current-password" className="mb-1.5 block text-sm font-semibold">
            Current password
          </label>
          <input
            id="profile-current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-new-password" className="mb-1.5 block text-sm font-semibold">
              New password
            </label>
            <input
              id="profile-new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="profile-confirm-password" className="mb-1.5 block text-sm font-semibold">
              Confirm password
            </label>
            <input
              id="profile-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={fieldClass}
            />
          </div>
        </div>
        {passwordError ? <StatusMessage tone="error">{passwordError}</StatusMessage> : null}
        {passwordSuccess ? <StatusMessage tone="success">{passwordSuccess}</StatusMessage> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={passwordStatus === "loading"}
            className="chromatic-cta inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
          >
            {passwordStatus === "loading" ? "Updating password..." : "Update password"}
          </button>
          <Link href="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
            Forgot password
          </Link>
        </div>
      </form>
    </div>
  );
}

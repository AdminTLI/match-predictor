"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

function ConfirmEmailInner() {
  const params = useSearchParams();
  const [message, setMessage] = useState("Confirming your new email…");

  useEffect(() => {
    const token = params.get("token") ?? "";
    if (!token) {
      setMessage("This confirmation link is missing.");
      return;
    }
    void fetch("/api/profile/email/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        setMessage(res.ok ? "Your email is updated." : json?.error || "Unable to confirm this email.");
      })
      .catch(() => setMessage("Unable to confirm this email."));
  }, [params]);

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <h1 className="text-2xl font-bold text-foreground">Confirm email</h1>
      <p className="mt-3 text-sm text-muted">{message}</p>
    </div>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-sm text-muted">Confirming your new email…</p>}>
      <ConfirmEmailInner />
    </Suspense>
  );
}

/**
 * Email pending beta applicants a link to finish account setup.
 *
 * Usage:
 *   npx tsx scripts/send-beta-completion-emails.ts
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY,
 * and the complete-registration Resend template.
 */
import { createClient } from "@supabase/supabase-js";
import { issueCompletionInvite, lookupAccountByEmail } from "../src/lib/auth/beta-completion";
import { loadEnvLocal } from "./load-env-local";

loadEnvLocal();

type ApplicationRow = {
  id: string;
  email: string;
  preferred_name: string | null;
  status: string;
  beta_access_id: string | null;
};

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  }

  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await client
    .from("beta_applications")
    .select("id,email,preferred_name,status,beta_access_id")
    .in("status", ["pending", "invited"])
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as ApplicationRow[];
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    if (row.beta_access_id) {
      skipped += 1;
      continue;
    }
    const account = await lookupAccountByEmail(row.email, client);
    if (account) {
      skipped += 1;
      continue;
    }
    const result = await issueCompletionInvite({ application: row, client });
    if (result.ok) {
      sent += 1;
    } else {
      failed += 1;
      console.error("[beta-complete] send failed", row.id, result.error);
    }
  }

  console.info(
    `[beta-complete] applicants=${rows.length} sent=${sent} skipped=${skipped} failed=${failed}`
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

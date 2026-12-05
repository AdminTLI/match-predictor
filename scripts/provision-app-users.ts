/**
 * Provision accepted app login users in public.beta_access.
 *
 * Usage:
 *   PROVISION_USERS_JSON='[{"username":"alice","password":"...","role":"admin","email":"alice@example.com"}]' \
 *     npx tsx scripts/provision-app-users.ts
 *
 * Optional:
 *   PROVISION_DELETE_USERNAMES='ilikecock,olduser'
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (e.g. via .env.local).
 */
import { createClient } from "@supabase/supabase-js";
import { hashPassword } from "../src/lib/auth/password";
import { isAppUserRole, type AppUserRole } from "../src/lib/auth/roles";
import { loadEnvLocal } from "./load-env-local";

loadEnvLocal();

type ProvisionUser = {
  username: string;
  password: string;
  role: AppUserRole;
  email: string;
};

function parseUsers(): ProvisionUser[] {
  const raw = process.env.PROVISION_USERS_JSON?.trim();
  if (!raw) {
    throw new Error(
      "Set PROVISION_USERS_JSON to a JSON array of {username,password,role,email}."
    );
  }
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("PROVISION_USERS_JSON must be a non-empty JSON array.");
  }
  return parsed.map((entry, index) => {
    const row = entry as Partial<ProvisionUser>;
    if (!row.username?.trim() || !row.password || !row.email?.trim()) {
      throw new Error(`Invalid user at index ${index}: username, password, email required.`);
    }
    if (!isAppUserRole(row.role)) {
      throw new Error(`Invalid role at index ${index}: expected user|admin.`);
    }
    return {
      username: row.username.trim(),
      password: row.password,
      role: row.role,
      email: row.email.trim().toLowerCase(),
    };
  });
}

function parseDeleteUsernames(): string[] {
  const raw = process.env.PROVISION_DELETE_USERNAMES?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const users = parseUsers();
  const deleteUsernames = parseDeleteUsernames();

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const username of deleteUsernames) {
    const { error, count } = await supabase
      .from("beta_access")
      .delete({ count: "exact" })
      .ilike("username", username);
    if (error) {
      throw new Error(`Failed deleting ${username}: ${error.message}`);
    }
    console.log(`deleted ${username}: ${count ?? 0} row(s)`);
  }

  for (const user of users) {
    const now = new Date().toISOString();
    const baseRow = {
      email: user.email,
      username: user.username,
      password_hash: hashPassword(user.password),
      status: "accepted",
      source: user.role === "admin" ? "admin" : "provisioned",
      marketing_opt_in: false,
      age_confirmed: true,
      accept_terms: true,
      accept_privacy: true,
      accept_disclaimer: true,
      updated_at: now,
      accepted_at: now,
    };

    const withRole = { ...baseRow, role: user.role };

    const { error: delError } = await supabase
      .from("beta_access")
      .delete()
      .ilike("username", user.username);
    if (delError) {
      throw new Error(`Failed clearing ${user.username}: ${delError.message}`);
    }

    let { error } = await supabase.from("beta_access").insert(withRole);
    if (error && /column .*role.* does not exist|Could not find the 'role' column/i.test(error.message)) {
      ({ error } = await supabase.from("beta_access").insert(baseRow));
    }
    if (error) {
      throw new Error(`Failed inserting ${user.username}: ${error.message}`);
    }
    console.log(`provisioned ${user.username} (${user.role})`);
  }

  const { data, error } = await supabase
    .from("beta_access")
    .select("username,status,source,role")
    .order("username");
  if (error) {
    const fallback = await supabase
      .from("beta_access")
      .select("username,status,source")
      .order("username");
    if (fallback.error) {
      throw new Error(fallback.error.message);
    }
    console.log("users:", fallback.data);
  } else {
    console.log("users:", data);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

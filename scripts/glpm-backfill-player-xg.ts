import { loadEnvLocal } from "./load-env-local";
import { backfillPlayerMatchXg } from "../src/lib/glpm/sportmonks/backfillPlayerXg";
import { tryCreateServiceClient } from "../src/lib/supabase";

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  const limit = Number(process.argv[2] ?? 40);
  const result = await backfillPlayerMatchXg({
    supabase,
    limit: Number.isFinite(limit) ? limit : 40,
  });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

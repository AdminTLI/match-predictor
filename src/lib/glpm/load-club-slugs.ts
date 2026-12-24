import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import {
  resolveClubSlug,
  type ClubSlugInput,
  type ResolvedClubSlug,
} from "@/lib/glpm/team-slug";

type Client = SupabaseClient<Database>;

export async function loadClubSlugInputs(client: Client): Promise<ClubSlugInput[]> {
  const { data } = await client.from("glpm_teams").select("sm_id,name,official_name").order("name");
  return (data ?? []).map((row) => ({
    smId: row.sm_id,
    name: row.name,
    officialName: row.official_name,
  }));
}

export async function resolveClubSlugFromDb(
  client: Client,
  slug: string
): Promise<ResolvedClubSlug | null> {
  const teams = await loadClubSlugInputs(client);
  return resolveClubSlug(slug, teams);
}

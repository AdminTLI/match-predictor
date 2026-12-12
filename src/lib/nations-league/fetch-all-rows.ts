import type { PostgrestFilterBuilder } from "@supabase/postgrest-js";

const PAGE = 1000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase query builder is not generic across tables here.
type AnyFilterBuilder = PostgrestFilterBuilder<any, any, any, any, any>;

/** Minimal client shape (full SupabaseClient or admin UntypedFrom). */
type FromClient = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
};

/** Paginate a Supabase select so we do not silently stop at the default 1000-row cap. */
export async function fetchAllRows<T extends Record<string, unknown>>(input: {
  supabase: FromClient;
  table: string;
  select: string;
  filter?: (query: AnyFilterBuilder) => AnyFilterBuilder;
}): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    // Apply filters/order before range so pagination is stable and complete.
    let query: AnyFilterBuilder = input.supabase
      .from(input.table)
      .select(input.select);
    if (input.filter) query = input.filter(query);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw new Error(`${input.table}: ${error.message}`);
    const batch = (data ?? []) as unknown as T[];
    out.push(...batch);
    if (batch.length < PAGE) break;
  }
  return out;
}

import {
  benchmarkServiceClient,
  type UntypedFrom,
} from "@/lib/benchmark/db";

export type { UntypedFrom };

/** Service-role client for admin aggregators (same untyped from() helper as benchmark). */
export function adminServiceClient(): UntypedFrom | null {
  return benchmarkServiceClient();
}

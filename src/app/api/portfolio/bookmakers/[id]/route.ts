import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient, type BookmakerRow } from "@/lib/portfolio/db";
import { mapBookmaker } from "@/lib/portfolio/mappers";
import { parsePatchBookmaker } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function loadOwned(
  client: NonNullable<ReturnType<typeof portfolioServiceClient>>,
  userId: string,
  id: string
): Promise<BookmakerRow | null> {
  const { data, error } = await client
    .from("user_bookmakers")
    .select("*")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as BookmakerRow | null) ?? null;
}

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parsePatchBookmaker(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const existing = await loadOwned(client, owner.owner.userId, id);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (parsed.data.isEnabled !== undefined) patch.is_enabled = parsed.data.isEnabled;
    if (parsed.data.sortOrder !== undefined) patch.sort_order = parsed.data.sortOrder;
    if (parsed.data.label !== undefined) {
      if (!existing.is_custom) {
        return NextResponse.json(
          { error: "Preset bookmakers cannot be renamed" },
          { status: 400 }
        );
      }
      patch.label = parsed.data.label;
    }

    const { data, error } = await client
      .from("user_bookmakers")
      .update(patch)
      .eq("user_id", owner.owner.userId)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ bookmaker: mapBookmaker(data as BookmakerRow) });
  } catch (err) {
    console.error("[portfolio/bookmakers/:id] PATCH", err);
    return NextResponse.json({ error: "Failed to update bookmaker" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;

  try {
    const existing = await loadOwned(client, owner.owner.userId, id);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!existing.is_custom) {
      return NextResponse.json(
        { error: "Preset bookmakers can only be disabled, not deleted" },
        { status: 400 }
      );
    }

    const { error, count } = await client
      .from("user_bookmakers")
      .delete({ count: "exact" })
      .eq("user_id", owner.owner.userId)
      .eq("id", id);

    if (error) throw new Error(error.message);
    if (!count) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portfolio/bookmakers/:id] DELETE", err);
    return NextResponse.json({ error: "Failed to delete bookmaker" }, { status: 500 });
  }
}

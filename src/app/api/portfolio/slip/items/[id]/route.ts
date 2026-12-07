import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import { portfolioServiceClient } from "@/lib/portfolio/db";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;

  try {
    const { error, count } = await client
      .from("user_bet_slip_items")
      .delete({ count: "exact" })
      .eq("user_id", owner.owner.userId)
      .eq("id", id);

    if (error) throw new Error(error.message);
    if (!count) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[portfolio/slip/items/:id] DELETE", err);
    return NextResponse.json({ error: "Failed to remove slip item" }, { status: 500 });
  }
}

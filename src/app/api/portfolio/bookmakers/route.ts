import { NextResponse, type NextRequest } from "next/server";
import { resolvePortfolioOwner } from "@/lib/auth/resolve-owner";
import {
  addCustomBookmaker,
  ensureDefaultBookmakers,
  portfolioServiceClient,
} from "@/lib/portfolio/db";
import { mapBookmaker } from "@/lib/portfolio/mappers";
import { parseCustomBookmaker } from "@/lib/portfolio/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  try {
    const rows = await ensureDefaultBookmakers(client, owner.owner.userId);
    return NextResponse.json({ bookmakers: rows.map(mapBookmaker) });
  } catch (err) {
    console.error("[portfolio/bookmakers] GET", err);
    return NextResponse.json({ error: "Failed to load bookmakers" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const owner = await resolvePortfolioOwner(request);
  if (!owner.ok) return owner.response;

  const client = portfolioServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseCustomBookmaker(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    await ensureDefaultBookmakers(client, owner.owner.userId);
    const row = await addCustomBookmaker(client, owner.owner.userId, parsed.data.label);
    return NextResponse.json({ bookmaker: mapBookmaker(row) }, { status: 201 });
  } catch (err) {
    console.error("[portfolio/bookmakers] POST", err);
    return NextResponse.json({ error: "Failed to add bookmaker" }, { status: 500 });
  }
}

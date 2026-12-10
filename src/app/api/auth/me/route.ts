import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  return NextResponse.json(
    {
      sub: auth.session.sub,
      role: auth.session.role,
    },
    { headers: PRIVATE_NO_STORE }
  );
}

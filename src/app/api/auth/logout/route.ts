import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  verifySessionToken,
} from "@/lib/auth/session";
import { revokeAuthSession } from "@/lib/auth/sessions";

export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  const token = getSessionTokenFromRequest(request);
  if (config && token) {
    const session = await verifySessionToken(token, config.secret);
    await revokeAuthSession(session?.sid);
  }
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}

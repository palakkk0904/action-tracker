import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/auth";

/**
 * Password-only access gate.
 * Set ACCESS_PASSWORD in your environment variables.
 * Visitors are sent to /login where they enter the password only (no username).
 * On success a cookie is set and they're let through.
 * If ACCESS_PASSWORD is not set the app is open (useful for local dev).
 */

export function middleware(req: NextRequest) {
  const password = process.env.ACCESS_PASSWORD;

  // No password set → open (local dev)
  if (!password) return NextResponse.next();

  // Always allow the login page and its API so users can authenticate.
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") {
    return NextResponse.next();
  }

  // Valid cookie → let through.
  const cookie = req.cookies.get(COOKIE_NAME)?.value;
  if (cookie === password) return NextResponse.next();

  // Otherwise redirect to the login page.
  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.searchParams.set("from", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    /*
     * Match all paths except Next.js internals and static files.
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};

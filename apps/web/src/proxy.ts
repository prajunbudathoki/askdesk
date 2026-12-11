import { type NextRequest, NextResponse } from "next/server";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { auth } from "@/lib/auth/server";

const LOGIN_URL = "/auth/sign-in";

// The widget is used by anonymous Visitors: its loader, iframe and API
// authenticate with embed grants and visitor tokens instead of a session.
const protect = auth.middleware({
  loginUrl: LOGIN_URL,
  publicRoutes: ["/", "/widget.js", "/embed", "/api/widget"],
});

/**
 * Optimistic, cookie-level route protection (Neon's middleware). Pages and
 * Server Actions still verify the session themselves.
 */
export async function proxy(request: NextRequest) {
  const response = await protect(request);
  const location = response.headers.get("location");
  if (response.status >= 300 && response.status < 400 && location) {
    const target = new URL(location, request.url);
    if (target.pathname === LOGIN_URL) {
      // Neon copies the request's query onto the login URL, including any
      // attacker-supplied redirectTo: always replace it with a validated path.
      const wanted = safeRedirectPath(
        request.nextUrl.pathname + request.nextUrl.search,
        "",
      );
      target.searchParams.delete("redirectTo");
      if (wanted) target.searchParams.set("redirectTo", wanted);
      const redirect = NextResponse.redirect(target);
      for (const cookie of response.cookies.getAll())
        redirect.cookies.set(cookie);
      return redirect;
    }
  }
  return response;
}

// The widget's routes (/widget.js, /embed/*, /api/widget/*) run on customers'
// sites for anonymous Visitors: they verify embed grants and Visitor tokens
// themselves, so no Teammate session code runs for them.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon\\.svg$|widget\\.js$|embed/|api/widget/).*)",
  ],
};

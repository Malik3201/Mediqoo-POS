import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { jwtVerify } from "jose";
import type { NextRequest } from "next/server";

// Next.js 16: Proxy runs in Node.js runtime (not Edge).
// jose works fully in Node.js — the Edge Runtime warning in build output is
// from bundling JWE code that we don't use; jwtVerify (JWS/HS256) is fine.

// ─────────────────────────────────────────────────────────────────────────────
// Admin middleware (NextAuth JWT)
// ─────────────────────────────────────────────────────────────────────────────

async function getAdminToken(req: NextRequest): Promise<any | null> {
  return await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
}

// ─────────────────────────────────────────────────────────────────────────────
// Portal middleware (custom portal JWT — Edge Runtime compatible via jose)
// ─────────────────────────────────────────────────────────────────────────────

async function isPortalAuthenticated(req: NextRequest): Promise<boolean> {
  try {
    const token = req.cookies.get("portal_token")?.value;
    if (!token) return false;
    const secret = process.env.PORTAL_JWT_SECRET;
    if (!secret) return false;
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

function withPortalNoCacheHeaders(res: NextResponse): NextResponse {
  // Never allow browser, CDN, or Next.js Router Cache to cache authenticated
  // portal redirects (307 -> /portal/login) or pages across session changes.
  res.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  res.headers.set("Vary", "Cookie, RSC, Next-Router-State-Tree, Next-Router-Prefetch");
  // Explicitly permit same-origin Geolocation for pharmacy map pin detection
  res.headers.set("Permissions-Policy", "geolocation=(self)");
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ── Portal routes ──────────────────────────────────────────────────────────

  // Public portal pages/APIs — no auth required
  const isPortalPublicPage =
    pathname === "/portal/login" ||
    pathname === "/portal/accept-invite" ||
    pathname.startsWith("/portal/accept-invite") ||
    pathname === "/portal/forgot-password" ||
    pathname === "/portal/reset-password";

  const isPortalPublicApi =
    pathname.startsWith("/api/portal/auth"); // login, logout, set-password, me

  // All other portal pages — require portal auth
  const isPortalPage =
    pathname.startsWith("/portal") && !isPortalPublicPage;

  // All other portal APIs — require portal auth (return JSON 401, NOT redirect)
  const isPortalApi =
    pathname.startsWith("/api/portal") && !isPortalPublicApi;

  if (isPortalPage || isPortalApi) {
    const authenticated = await isPortalAuthenticated(req);

    if (!authenticated) {
      if (isPortalApi) {
        // Per correction #5: APIs return JSON 401, never redirect to HTML login
        return withPortalNoCacheHeaders(
          NextResponse.json(
            { error: "missing_token", message: "Authentication required" },
            { status: 401 }
          )
        );
      }
      // Portal pages redirect to login — never cache this redirect!
      return withPortalNoCacheHeaders(
        NextResponse.redirect(new URL("/portal/login", req.url))
      );
    }

    // Authenticated portal users on /portal → redirect /portal → /portal/dashboard
    if (pathname === "/portal" || pathname === "/portal/") {
      return withPortalNoCacheHeaders(
        NextResponse.redirect(new URL("/portal/dashboard", req.url))
      );
    }

    return withPortalNoCacheHeaders(NextResponse.next());
  }

  // Redirect authenticated portal users away from login page
  if (isPortalPublicPage && pathname === "/portal/login") {
    const authenticated = await isPortalAuthenticated(req);
    if (authenticated) {
      return withPortalNoCacheHeaders(
        NextResponse.redirect(new URL("/portal/dashboard", req.url))
      );
    }
    return withPortalNoCacheHeaders(NextResponse.next());
  }

  // ── Admin & Sales Agent routes ─────────────────────────────────────────────

  const isAdminAuthPage = pathname.startsWith("/auth");

  if (isAdminAuthPage) {
    const token = await getAdminToken(req);
    if (token) {
      const target = token.role === "sales_agent" ? "/agent" : "/dashboard";
      return NextResponse.redirect(new URL(target, req.url));
    }
    return NextResponse.next();
  }

  // Protect admin routes — everything except public routes (and secret-authenticated internal webhooks)
  const isStaticPublicAsset =
    pathname.startsWith("/images/") ||
    pathname.startsWith("/downloads/") ||
    pathname.startsWith("/pos/") ||
    /\.(png|jpg|jpeg|webp|svg|ico|gif|woff2|woff|apk|zip|txt|xml|webmanifest)$/i.test(pathname);

  const isPublicRoute =
    isStaticPublicAsset ||
    pathname.startsWith("/api/public") ||
    pathname.startsWith("/api/v1/public") ||
    pathname.startsWith("/api/internal/storefront") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/updates") ||
    pathname.startsWith("/api/cron") ||   // cron routes verify Bearer CRON_SECRET internally
    pathname.startsWith("/renewal-copy") || // signed HMAC token 1-click clipboard copy page
    pathname.startsWith("/api/portal") || // portal APIs handled above or are public
    pathname.startsWith("/portal") ||     // portal pages handled above
    pathname.startsWith("/download") ||
    pathname.startsWith("/android-app") ||
    pathname.startsWith("/owner-app") ||
    pathname.startsWith("/demo") ||
    pathname === "/";

  if (!isPublicRoute) {
    const token = await getAdminToken(req);
    if (!token) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }
      let from = pathname;
      if (req.nextUrl.search) {
        from += req.nextUrl.search;
      }
      return NextResponse.redirect(
        new URL(`/auth?from=${encodeURIComponent(from)}`, req.url)
      );
    }

    // Strict Sales Agent isolation: Sales Agents can ONLY access /agent, /api/agent/*, and /api/admin/quick-trial.
    if (token.role === "sales_agent") {
      const allowedAgentPath =
        pathname === "/agent" ||
        pathname.startsWith("/agent/") ||
        pathname.startsWith("/api/agent") ||
        pathname === "/api/admin/quick-trial" ||
        pathname.startsWith("/api/admin/quick-trial/");

      if (!allowedAgentPath) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json(
            { ok: false, error: "Forbidden: Sales Agents only have access to the 3-Day Trial panel." },
            { status: 403 }
          );
        }
        return NextResponse.redirect(new URL("/agent", req.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  // Bypass Next.js 16 Node.js proxy completely for public APIs, static assets,
  // downloads, and public marketing pages so they consume ZERO Fluid Active CPU.
  // Admin (/dashboard, /api/admin, ...), Agent (/agent, /api/agent), Portal (/portal, /api/portal),
  // and /auth stay 100% protected.
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|api/public|api/v1/public|api/internal/storefront|api/updates|api/cron|api/auth|images/|downloads/|pos/|renewal-copy|download$|android-app$|owner-app$|demo$|$|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif|woff2|woff|apk|zip|txt|xml|webmanifest)$).*)",
  ],
};

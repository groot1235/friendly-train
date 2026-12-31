import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_EXACT_PATHS = new Set([
  "/",
  "/pricing",
  "/terms",
  "/privacy",
  "/refund",
  "/robots.txt",
  "/sitemap.xml",
  "/icon.svg",
  "/favicon.ico",
]);

const PUBLIC_PREFIX_PATHS = [
  "/sign-in",
  "/sign-up",
  "/api/inngest",
  "/api/webhooks",
];

const PROTECTED_PREFIX_PATHS = [
  "/dashboard",
  "/campaigns",
  "/settings",
  "/select-org",
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isPublicRoute(req: NextRequest): boolean {
  const { pathname } = req.nextUrl;
  if (PUBLIC_EXACT_PATHS.has(pathname)) {
    return true;
  }
  return PUBLIC_PREFIX_PATHS.some((prefix) => matchesPrefix(pathname, prefix));
}

function isProtectedRoute(req: NextRequest): boolean {
  const { pathname } = req.nextUrl;
  return PROTECTED_PREFIX_PATHS.some((prefix) =>
    matchesPrefix(pathname, prefix),
  );
}

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;

  if (pathname === "/") {
    const { userId, orgId } = await auth();
    if (userId) {
      return NextResponse.redirect(
        new URL(orgId ? "/dashboard" : "/select-org", req.url),
      );
    }
    return NextResponse.next();
  }

  if (isPublicRoute(req)) {
    return NextResponse.next();
  }

  if (isProtectedRoute(req)) {
    await auth.protect();
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Clerk's production proxy also serves the sign-in widget's JavaScript.
    "/__clerk/:path*",
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};

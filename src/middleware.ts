import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { env, hasSupabase } from "@/lib/env";
import { locales, defaultLocale, primaryLocale, type Locale } from "@/lib/i18n/index";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Paths that must never trigger a locale redirect. */
const SKIP_PREFIXES = ["/api/", "/auth/", "/_next/", "/favicon"];

function shouldSkipLocale(pathname: string): boolean {
  if (SKIP_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  // Static files (contain a dot in the last segment)
  const last = pathname.split("/").pop() ?? "";
  return last.includes(".");
}

/** Detect the preferred locale from Accept-Language header or the NEXT_LOCALE cookie. */
function detectLocale(request: NextRequest): Locale {
  // 1. Cookie wins (user explicitly switched language)
  const cookie = request.cookies.get("NEXT_LOCALE")?.value;
  if (cookie === "en" || cookie === "bs") return cookie;

  // 2. Accept-Language header — match Bosnian/Croatian/Serbian (very close to bs)
  const acceptLang = request.headers.get("accept-language") ?? "";
  if (/^(bs|hr)[-,;\s]|[,;\s](bs|hr)[-,;\s]/i.test(acceptLang + " ")) return "bs";

  // 3. Nothing stated: serve the market this product sells to.
  return primaryLocale;
}

/** True for a request for a file (an image, a font, robots.txt): never a page. */
function isFileRequest(pathname: string): boolean {
  if (pathname.startsWith("/_next/")) return true;
  const last = pathname.split("/").pop() ?? "";
  return last.includes(".");
}

/**
 * How long the session refresh may take before the page is served without
 * it. Supabase Auth answers in ~10 ms when healthy; on 2026-11-27 it took
 * 15-29 s under a burst, and every request waited, so the whole site returned
 * 504 MIDDLEWARE_INVOCATION_TIMEOUT for a signed-in visitor. A page served
 * without the refresh still works: pages and actions check the user again.
 */
const SESSION_REFRESH_TIMEOUT_MS = 3000;

/** True when the visitor carries a Supabase session cookie at all. */
function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
}

/** Run Supabase session refresh and return the response. */
async function refreshSupabaseSession(request: NextRequest): Promise<NextResponse> {
  if (!hasSupabase || !env.supabaseUrl || !env.supabaseAnonKey) {
    return NextResponse.next();
  }
  // Nobody signed in: nothing to refresh, and no call to Supabase.
  if (!hasSessionCookie(request)) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = await Promise.race([
    supabase.auth.getUser().then(() => false, () => false),
    new Promise<true>((resolve) => {
      timer = setTimeout(() => resolve(true), SESSION_REFRESH_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
  if (timedOut) {
    console.warn("[middleware] session refresh timed out", { path: request.nextUrl.pathname });
    return NextResponse.next({ request });
  }
  return response;
}

// ─── Middleware ───────────────────────────────────────────────────────────────

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Files (images, fonts, robots.txt) need neither a locale nor a session:
  // refreshing the session for each of a page's 30 images is what flooded
  // Supabase Auth on 2026-11-27.
  if (isFileRequest(pathname)) return NextResponse.next();

  // API routes and auth callbacks: no locale redirect, session refreshed.
  if (shouldSkipLocale(pathname)) {
    return refreshSupabaseSession(request);
  }

  // Supabase sends email confirmation links to the site root carrying `?code=`.
  // Forwarding that here rather than from the landing page means the landing
  // never has to read searchParams, which is the only thing that was forcing
  // it to render dynamically on every request.
  const code = request.nextUrl.searchParams.get("code");
  const isSiteRoot =
    pathname === "/" || locales.some((loc) => pathname === `/${loc}`);
  if (code && isSiteRoot) {
    const next = request.nextUrl.searchParams.get("next");
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    url.search = "";
    url.searchParams.set("code", code);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  // Check if pathname already has a known locale prefix
  const hasLocalePrefix = locales.some(
    (loc) => pathname === `/${loc}` || pathname.startsWith(`/${loc}/`),
  );

  if (!hasLocalePrefix) {
    // Redirect to the locale-prefixed URL
    const locale = detectLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    const response = NextResponse.redirect(url);
    // Persist locale preference for future redirects (e.g. after Server Actions)
    response.cookies.set("NEXT_LOCALE", locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return response;
  }

  // Extract the active locale from the path and keep the cookie in sync
  const activeLocale =
    (locales.find(
      (loc) => pathname === `/${loc}` || pathname.startsWith(`/${loc}/`),
    ) as Locale | undefined) ?? defaultLocale;

  const response = await refreshSupabaseSession(request);
  response.cookies.set("NEXT_LOCALE", activeLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     *  - _next/static  (static files)
     *  - _next/image   (image optimisation)
     *  - favicon.ico
     *  - .well-known   (files other services fetch by exact path, such as
     *                   Apple Pay's domain association: a locale redirect
     *                   there fails their verification)
     */
    "/((?!_next/static|_next/image|favicon.ico|\\.well-known/|.*\\.(?:webp|avif|png|jpe?g|gif|svg|ico|woff2?|ttf|mp4|webm)$).*)",
  ],
};

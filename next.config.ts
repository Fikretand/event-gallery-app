import type { NextConfig } from "next";

const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins,
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
    // The site's CSS is ~23 KB. As separate files it blocked the first paint
    // (PageSpeed: ~490 ms on mobile); inlined into the HTML it arrives with
    // the document.
    inlineCss: true,
  },
  // Native node modules can't be bundled by Turbopack (`.node` binaries fail
  // with "non-ecmascript placeable asset"). Mark them as external so they're
  // loaded from node_modules at runtime instead.
  serverExternalPackages: ["@resvg/resvg-js", "sharp"],
  // The QR poster renderer loads TTF fonts from /public so Resvg can embed
  // real glyphs (Vercel's serverless image has no system fonts available).
  // Next.js wouldn't auto-trace these binary assets, so we list them
  // explicitly so they ship with the serverless function bundle.
  outputFileTracingIncludes: {
    "/api/events/[slug]/qr-poster": ["./public/fonts/poster/**/*.ttf"],
  },
  async rewrites() {
    // Apple Pay (and with it Google Pay) in the embedded Whop checkout needs
    // this domain verified. Apple fetches the association file at this exact
    // path; Whop hosts the file, and proxying it means it can never drift from
    // the copy Whop registered with Apple. See WHOP_SETUP.md.
    return [
      {
        source: "/.well-known/apple-developer-merchantid-domain-association",
        destination:
          "https://whop.com/.well-known/apple-platform-integrator/apple-developer-merchantid-domain-association",
      },
    ];
  },
  async redirects() {
    // The christening page was replaced by prom night ("maturalna večer"),
    // which fits the BiH market better. Keep old links and search results
    // landing somewhere useful.
    return [
      {
        source: "/:locale(en|bs)/dogadjaji/krstenje",
        destination: "/:locale/dogadjaji/maturalna-vecer",
        permanent: true,
      },
      // Short links for the discount page, for profile bios and stories.
      // Temporary (307), so the target can change without browsers keeping
      // the old one. /ig and /tt tag the source, which /admin/leads shows.
      { source: "/popust", destination: "/bs/popust", permanent: false },
      { source: "/ig", destination: "/bs/popust?utm_source=instagram&utm_medium=bio", permanent: false },
      { source: "/tt", destination: "/bs/popust?utm_source=tiktok&utm_medium=bio", permanent: false },
      // The same for the wedding guide. Exact paths only: the PDF and photos
      // under /vodic/… are files and must keep working.
      { source: "/vodic", destination: "/bs/vodic/vjencanje?utm_source=instagram&utm_medium=bio", permanent: false },
      { source: "/vodic-tt", destination: "/bs/vodic/vjencanje?utm_source=tiktok&utm_medium=bio", permanent: false },
      { source: "/vodic-dm", destination: "/bs/vodic/vjencanje?utm_source=instagram&utm_medium=dm", permanent: false },
      { source: "/vodic-story", destination: "/bs/vodic/vjencanje?utm_source=instagram&utm_medium=story", permanent: false },
    ];
  },
  async headers() {
    // Galleries and guest upload pages are reachable by link alone, so assume
    // the link will eventually leak — into a group chat, a screenshot, a
    // forwarded message. These headers decide what happens when it does.
    //
    // The pages already render `noindex` through `privateMetadata`. The header
    // repeats it because a crawler that fetches the URL without executing the
    // page — or fetches a file rather than a document — never sees the meta
    // tag. Belt and braces, and they cost nothing.
    const privatePaths = [
      "/gallery/:path*",
      "/upload/:path*",
      "/dashboard/:path*",
      "/admin/:path*",
      "/:locale(en|bs)/gallery/:path*",
      "/:locale(en|bs)/upload/:path*",
      "/:locale(en|bs)/dashboard/:path*",
      "/:locale(en|bs)/admin/:path*",
    ];

    const noIndex = {
      key: "X-Robots-Tag",
      value: "noindex, nofollow, noimageindex, noarchive",
    };

    // Without this, clicking any outbound link from a gallery hands the
    // destination the full secret URL in the Referer header. A gallery link is
    // the only thing protecting those photographs when no PIN is set.
    const noReferrer = { key: "Referrer-Policy", value: "no-referrer" };

    return [
      ...privatePaths.map((source) => ({ source, headers: [noIndex, noReferrer] })),
      {
        // The marketing pages are meant to be indexed, but still should not
        // leak full URLs to third parties they link out to.
        source: "/:path*",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
    ];
  },
};

export default nextConfig;

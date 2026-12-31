import type { NextConfig } from "next";

// Permit only the configured loopback API in isolated local rehearsals.
const apiOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const localApi = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(apiOrigin) ? " " + apiOrigin : "";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https: wss: blob: https://va.vercel-scripts.com https://vitals.vercel-insights.com" + localApi,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "media-src 'self' data: blob:",
].join("; ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
];

const crossOriginIsolatedHeaders = [
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  {
    key: "Cross-Origin-Embedder-Policy",
    value: "require-corp",
  },
];

const sameOriginResourceHeaders = [
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    key: "Cross-Origin-Embedder-Policy",
    value: "require-corp",
  },
];

const immutableVariantNetworkHeaders = [
  ...sameOriginResourceHeaders,
  {
    key: "Cache-Control",
    value: "public, max-age=31536000, immutable",
  },
];

const cacheableEngineAssetHeaders = [
  ...sameOriginResourceHeaders,
  {
    key: "Cache-Control",
    value: "public, max-age=86400, stale-while-revalidate=604800",
  },
];

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [
      {
        source: "/analysis-board",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/dev/variant-runtime-probe",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/dev/atomic-rating-sparring-session",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/dev/crazyhouse-drop-probe",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/dev/crazyhouse-rating-sparring-session",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/train/rating-sparring/atomic",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/train/rating-sparring/crazyhouse",
        headers: [...securityHeaders, ...crossOriginIsolatedHeaders],
      },
      {
        source: "/fairy-stockfish/:path*",
        headers: cacheableEngineAssetHeaders,
      },
      {
        source: "/maia2/:path*",
        headers: cacheableEngineAssetHeaders,
      },
      {
        source: "/stockfish/:path*",
        headers: cacheableEngineAssetHeaders,
      },
      {
        source: "/variant-runtime/:path*",
        headers: cacheableEngineAssetHeaders,
      },
      {
        source: "/variant-runtime/networks/:path*.nnue.gz",
        headers: immutableVariantNetworkHeaders,
      },
      {
        source: "/variant-runtime/networks/:path*.nnue",
        headers: immutableVariantNetworkHeaders,
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

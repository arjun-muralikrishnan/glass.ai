import type { NextConfig } from "next";

/**
 * Path prefix for OCI Object Storage, e.g. `/n/<namespace>/b/<bucket>/o`.
 * Next copies `basePath` into `assetPrefix` when assetPrefix is left empty,
 * so chunks and routes share one prefix. Unset keeps local builds at `/`.
 */
function ociBasePath(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_OCI_BASE_PATH?.trim();
  if (!raw) return undefined;
  const prefixed = raw.startsWith("/") ? raw : `/${raw}`;
  return prefixed.replace(/\/+$/, "");
}

const basePath = ociBasePath();

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

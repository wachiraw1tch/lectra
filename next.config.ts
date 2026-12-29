import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    // pdfjs-dist optionally references the Node `canvas` module; never bundle it.
    resolveAlias: {
      canvas: { browser: "./src/lib/pdf/empty-module.ts" },
    },
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O Playwright usa NEXT_DIST_DIR=.next-e2e: o servidor dos testes nunca
  // disputa a pasta .next com `pnpm build` ou com um `pnpm dev` aberto.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  cacheComponents: true,
  partialPrefetching: true,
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

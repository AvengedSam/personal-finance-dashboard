import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static files only: the app has no server, so statements never leave the browser.
  output: "export",
  // Pages as folder/index.html, so any static host (and a plain local server) finds /review/ and the rest
  trailingSlash: true,
  agentRules: false,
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

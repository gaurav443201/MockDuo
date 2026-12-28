import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {
    resolveAlias: {
      "monaco-editor/esm/vs/editor/editor.api.js":
        "monaco-editor/editor/editor.api.js",
      "y-protocols/awareness": "./src/lib/y-awareness-shim.ts",
    },
  },
};

export default nextConfig;

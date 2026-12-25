import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import { resolve } from "node:path";

if (process.env.PUBLIC_DEMO_MODE?.trim().toLowerCase() !== "true") {
  loadEnvConfig(resolve(__dirname, "../.."));
}

const nextConfig: NextConfig = {
  transpilePackages: ["@claim/core", "@claim/evaluation", "@claim/fixtures"],
  outputFileTracingRoot: resolve(__dirname, "../.."),
};
export default nextConfig;

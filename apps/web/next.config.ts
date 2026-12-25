import type { NextConfig } from "next";
import { resolve } from "node:path";

const nextConfig: NextConfig = { transpilePackages: ["@claim/core", "@claim/evaluation", "@claim/fixtures"], outputFileTracingRoot: resolve(__dirname, "../..") };
export default nextConfig;

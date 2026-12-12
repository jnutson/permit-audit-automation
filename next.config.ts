import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep PDF and SDK libraries out of the bundle; they run server-side only.
  serverExternalPackages: ["unpdf", "@anthropic-ai/sdk", "@tavily/core"],
};

export default nextConfig;

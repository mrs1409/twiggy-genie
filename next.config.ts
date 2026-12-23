import type { NextConfig } from "next";

const config: NextConfig = {
  // Without this, Next.js notices lockfiles in parent folders and warns.
  turbopack: { root: import.meta.dirname },
};

export default config;

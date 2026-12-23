import type { NextConfig } from "next";

const config: NextConfig = {
  // Without this, Next.js notices lockfiles in parent folders and warns.
  turbopack: { root: import.meta.dirname },
  // `next dev` would otherwise write an AGENTS.md. Our rules are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;

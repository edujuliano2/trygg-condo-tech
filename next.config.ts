import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Evita que `next dev` altere automaticamente o AGENTS.md aprovado do projeto.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;

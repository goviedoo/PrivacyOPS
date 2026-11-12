import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prisma usa binarios nativos: no empaquetarlos en el bundle de route handlers.
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};

export default nextConfig;

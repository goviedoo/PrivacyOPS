import type { NextConfig } from "next";

// Cabeceras de seguridad para todas las rutas (páginas y API).
// Limitación: script-src y style-src llevan 'unsafe-inline' porque Next inyecta scripts y estilos inline.
// Usar nonces (middleware por petición) eliminaría ese 'unsafe-inline': queda pendiente para una ronda posterior.
// En desarrollo (next dev) se añade 'unsafe-eval': React y el refresco en caliente lo necesitan. Nunca en producción.
const DESARROLLO = process.env.NODE_ENV === "development";

const CABECERAS_SEGURIDAD = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      `script-src 'self' 'unsafe-inline'${DESARROLLO ? " 'unsafe-eval'" : ""}`,
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Prisma usa binarios nativos: no empaquetarlos en el bundle de route handlers.
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  // No anunciar la tecnología del servidor.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: CABECERAS_SEGURIDAD }];
  },
};

export default nextConfig;

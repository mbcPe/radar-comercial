import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Opcional: servir la app bajo una ruta (p. ej. /lead_comercial)
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  // Sin caché entre compilaciones: el 2026-12-28 reutilizó una hoja de estilos vieja y se
  // habría publicado sin los últimos cambios de globals.css
  experimental: { turbopackFileSystemCacheForBuild: false },
};

export default nextConfig;

// En `next dev` da acceso a D1 local (versión Cloudflare) vía getCloudflareContext
if (process.env.NEXT_PUBLIC_BACKEND === "d1") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}

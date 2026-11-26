import type { NextConfig } from "next";

// Cabeçalhos de segurança aplicados a todas as páginas
const seguranca = [
  { key: "X-Frame-Options", value: "DENY" }, // ninguém embute o sistema em outro site
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Bibliotecas de exportação rodam só no servidor, fora do empacotamento
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  async headers() {
    return [{ source: "/:path*", headers: seguranca }];
  },
};

export default nextConfig;

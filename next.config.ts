import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Le layout racine est dans [lang] : sans cette option, la page 404 n'aurait pas d'attribut lang.
  experimental: { globalNotFound: true },
  redirects: async () => [
    { source: "/", destination: "/fr", permanent: false },
    // Adresse du CV sur l'ancien site.
    { source: "/images/CV-VD.pdf", destination: "/cv/CV-Valere-Douille.pdf", permanent: false },
  ],
};

export default nextConfig;

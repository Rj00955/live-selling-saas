import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // La validation "instant navigation" est limitée aux pages qui la demandent
    // explicitement : notre AuthProvider affiche un écran de chargement pendant
    // la vérification de la session, ce qui déclenchait un avertissement.
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
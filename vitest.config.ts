import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    {
      // Next fournit les dimensions à l'import d'une image, Vite fournit seulement une URL.
      name: "next-image",
      enforce: "pre",
      load: (id) =>
        /\.(jpg|webp)$/.test(id)
          ? 'export default { src: "/image.jpg", width: 800, height: 600 }'
          : undefined,
    },
  ],
  test: { include: ["tests/**/*.test.{ts,tsx}"], restoreMocks: true, unstubGlobals: true },
});

import { defineConfig, fontProviders } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://Cr15t14S.github.io",
  base: "/normal-a-binomial",
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Fira Sans",
      cssVariable: "--font-fira-sans",
      weights: [400, 500, 600, 700],
      styles: ["normal"],
      subsets: ["latin", "greek"],
      display: "swap",
      fallbacks: [
        "ui-sans-serif",
        "system-ui",
        "Segoe UI",
        "Roboto",
        "Helvetica Neue",
        "Arial",
        "sans-serif",
      ],
    },
    {
      provider: fontProviders.fontsource(),
      name: "Fira Code",
      cssVariable: "--font-fira-code",
      // Fontsource sirve Fira Code como fuente variable (eje wght 300–700):
      // un solo archivo por subset cubre 400, 500 y 600.
      weights: ["400 600"],
      styles: ["normal"],
      subsets: ["latin", "greek"],
      display: "swap",
      fallbacks: [
        "ui-monospace",
        "SFMono-Regular",
        "Menlo",
        "Consolas",
        "Liberation Mono",
        "monospace",
      ],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});

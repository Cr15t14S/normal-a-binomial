import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://Cr15t14S.github.io",
  base: "/normal-a-binomial",
  vite: {
    plugins: [tailwindcss()],
  },
});

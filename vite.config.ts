import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  base: "https://irrationalpie7.github.io/workskin-helper/",
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: "serve",
  },
  plugins: [react()],
  build: {
    // Note: this just hides the warning, which I find good enough for now
    chunkSizeWarningLimit: 1600,
  },
});

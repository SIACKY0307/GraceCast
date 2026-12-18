import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ["**/release/**", "**/release-build/**"] },
  },
  build: {
    rollupOptions: {
      input: {
        operator: resolve(__dirname, "index.html"),
        output: resolve(__dirname, "output.html"),
      },
    },
  },
});

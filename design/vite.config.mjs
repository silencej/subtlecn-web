import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  build: {
    outDir: "dist/client",
    rollupOptions: {
      input: {
        home: resolve(projectRoot, "index.html"),
        about: resolve(projectRoot, "about.html"),
        products: resolve(projectRoot, "products.html"),
        productDetail: resolve(projectRoot, "product-detail.html"),
        research: resolve(projectRoot, "research.html"),
        researchDetail: resolve(projectRoot, "research-detail.html"),
        news: resolve(projectRoot, "news.html"),
        newsDetail: resolve(projectRoot, "news-detail.html"),
        contact: resolve(projectRoot, "contact.html"),
      },
    },
  },
  optimizeDeps: {
    include: ["react", "react-dom/client"],
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/site.js"],
    },
  },
  plugins: [react()],
});

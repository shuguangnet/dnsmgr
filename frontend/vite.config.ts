import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/static/app/",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "../public/static/app"),
    emptyOutDir: true,
    manifest: true,
    target: "es2020",
    rollupOptions: {
      input: path.resolve(__dirname, "src/main.tsx"),
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("lucide-react")) return "vendor-icons"
            if (id.includes("cmdk")) return "vendor-cmdk"
            if (id.includes("@radix-ui")) return "vendor-radix"
            return "vendor"
          }
        },
      },
    },
  },
})

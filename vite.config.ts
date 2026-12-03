import { defineConfig, loadEnv } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "node:path"

export default defineConfig(({ mode }) => {
  // Same API_PORT the API server listens on (shell env or .env), so two checkouts can run side by side.
  const env = { ...loadEnv(mode, import.meta.dirname, ""), ...process.env }
  const apiPort = Number(env.API_PORT ?? 8787)

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    server: { port: 5173, proxy: { "/api": `http://localhost:${apiPort}` } },
  }
})

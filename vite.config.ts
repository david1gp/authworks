import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig, loadEnv } from "vite"
import { e2eApiProxyPrefixes } from "./e2e/harness/e2eApiProxyPrefixes.js"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "")
  const apiPort = Number(env.AUTHWORKS_PORT ?? env.PORT ?? 3000)
  const uiPort = Number(env.UI_PORT ?? 5173)
  // Vite forwards browser console output to the terminal automatically when it detects an AI agent,
  // which floods E2E logs with expected diagnostics. Keep it opt-in.
  const forwardConsole = env.AUTHWORKS_UI_FORWARD_CONSOLE === "1"
  // One shared options object: every API prefix forwards to the same target.
  // `changeOrigin: false` keeps the browser's Host header (the string shorthand implies `changeOrigin: true`, which
  // rewrites Host to 127.0.0.1 and breaks host-based realm resolution with `realms.not-found`).
  const apiProxy = { changeOrigin: false, target: `http://127.0.0.1:${apiPort}` }

  return {
    plugins: [solid(), tailwindcss()],
    resolve: { dedupe: ["solid-js", "@solidjs/web"] },
    server: {
      forwardConsole,
      port: uiPort,
      strictPort: true,
      proxy: {
        ...Object.fromEntries(
          e2eApiProxyPrefixes.map((prefix) => [`^${prefix.replaceAll(".", "\\.")}(/|$|\\?)`, apiProxy]),
        ),
      },
    },
    build: {
      outDir: "dist/ui",
      emptyOutDir: false,
    },
  }
})

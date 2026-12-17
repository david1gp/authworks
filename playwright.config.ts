import { defineConfig, devices } from "@playwright/test"
import { e2eDevEnvironmentPort } from "./e2e/harness/e2eDevEnvironmentPort.js"
import { e2eStateDirResolve } from "./e2e/harness/e2eStateDirResolve.js"
import { e2eTargetRequire } from "./e2e/harness/e2eTargetResolve.js"

// Fail closed: no default target. This throw runs at config load, before
// Playwright launches any browser or request (including `playwright --list`).
const resolvedTarget = e2eTargetRequire(process.env)
const target = resolvedTarget.target

const suiteKind = process.env.AUTHWORKS_E2E_SUITE_KIND
const isLive = suiteKind === "live"
const localPortOverride = process.env.AUTHWORKS_E2E_LOCAL_PORT
const localPort = localPortOverride ?? "5174"
if (!isLive && (!/^[1-9]\d*$/.test(localPort) || Number(localPort) > 65535)) {
  throw new Error("AUTHWORKS_E2E_LOCAL_PORT must be an integer between 1 and 65535")
}
const localOrigin = `http://127.0.0.1:${localPort}`
// The vite dev server proxies unmocked API calls to this port. Pin it to the harness dev API instead of
// inheriting a stray AUTHWORKS_PORT/PORT (vite.config.ts falls back to 3000). Specs with their own in-process
// fixture servers route their traffic with page.route and are unaffected.
const localApiPort = process.env.AUTHWORKS_E2E_API_PORT ?? String(e2eDevEnvironmentPort)
if (!isLive && (!/^[1-9]\d*$/.test(localApiPort) || Number(localApiPort) > 65535)) {
  throw new Error("AUTHWORKS_E2E_API_PORT must be an integer between 1 and 65535")
}
// Reusing a server already listening on the UI port can silently run specs against a stale or foreign
// server, so it is an explicit opt-in.
const reuseExistingServer = process.env.AUTHWORKS_E2E_REUSE_SERVER === "1"

const liveTestMatch = process.env.AUTHWORKS_E2E_TEST_MATCH?.split(",").filter((entry) => entry.length > 0)

const liveTestIgnore =
  process.env.AUTHWORKS_E2E_TEST_IGNORE?.split(",").filter((entry) => entry.length > 0) ?? undefined

const liveArtifactsDir = (() => {
  const stateDir = e2eStateDirResolve()
  if (!stateDir.success) return undefined
  return `${stateDir.data.replace(/\/+$/, "")}/${target}/artifacts`
})()

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  testMatch: isLive ? (liveTestMatch ?? ["**/*.spec.ts"]) : undefined,
  testIgnore: isLive
    ? liveTestIgnore
    : ["**/productionAuthentication.spec.ts", "**/productionAccountRegression.spec.ts"],
  retries: 0,
  // Live runs keep Playwright's temporary artifacts per state directory so concurrent runs in one checkout
  // never wipe each other's trace files.
  ...(liveArtifactsDir === undefined || !isLive ? {} : { outputDir: liveArtifactsDir }),
  timeout: isLive ? 180_000 : undefined,
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: isLive ? resolvedTarget.baseUrl : localOrigin,
    trace: isLive ? "retain-on-failure" : "off",
    ...devices["Desktop Chrome"],
  },
  webServer: isLive
    ? undefined
    : {
        command: `env UI_PORT=${localPort} AUTHWORKS_PORT=${localApiPort} bunx vite --host 127.0.0.1`,
        url: `${localOrigin}/demo`,
        reuseExistingServer,
        timeout: 60_000,
      },
})

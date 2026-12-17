import { expect, test } from "bun:test"
import { spawnSync } from "node:child_process"

function configRead(port?: string, extra: NodeJS.ProcessEnv = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, AUTHWORKS_E2E_SUITE_KIND: "local", AUTHWORKS_E2E_TARGET: "local" }
  delete env.AUTHWORKS_E2E_LOCAL_PORT
  delete env.AUTHWORKS_E2E_API_PORT
  delete env.AUTHWORKS_E2E_REUSE_SERVER
  if (port !== undefined) env.AUTHWORKS_E2E_LOCAL_PORT = port
  Object.assign(env, extra)
  return spawnSync("bun", ["-e", 'import config from "./playwright.config.ts"; console.log(JSON.stringify(config))'], {
    encoding: "utf8",
    env,
  })
}

test("local Playwright uses the default port and does not reuse an existing server by default", () => {
  const result = configRead()
  expect(result.status).toBe(0)
  const config = JSON.parse(result.stdout)
  expect(config.use.baseURL).toBe("http://127.0.0.1:5174")
  expect(config.webServer.url).toBe("http://127.0.0.1:5174/demo")
  expect(config.webServer.command).toContain("UI_PORT=5174")
  expect(config.webServer.reuseExistingServer).toBe(false)
})

test("local Playwright reuses an existing server only with the explicit opt-in", () => {
  const result = configRead(undefined, { AUTHWORKS_E2E_REUSE_SERVER: "1" })
  expect(result.status).toBe(0)
  expect(JSON.parse(result.stdout).webServer.reuseExistingServer).toBe(true)
})

test("local Playwright pins the vite API proxy to the harness dev API despite ambient ports", () => {
  const result = configRead(undefined, { AUTHWORKS_PORT: "3000", PORT: "3001" })
  expect(result.status).toBe(0)
  const command: string = JSON.parse(result.stdout).webServer.command
  expect(command).toContain("AUTHWORKS_PORT=5190")
  const override = configRead(undefined, { AUTHWORKS_E2E_API_PORT: "15190" })
  expect(JSON.parse(override.stdout).webServer.command).toContain("AUTHWORKS_PORT=15190")
})

test("local Playwright uses an override consistently", () => {
  const result = configRead("15174")
  expect(result.status).toBe(0)
  const config = JSON.parse(result.stdout)
  expect(config.use.baseURL).toBe("http://127.0.0.1:15174")
  expect(config.webServer.url).toBe("http://127.0.0.1:15174/demo")
  expect(config.webServer.command).toContain("UI_PORT=15174")
  expect(config.webServer.reuseExistingServer).toBe(false)
})

test("local Playwright rejects invalid port overrides", () => {
  for (const port of ["", "0", "65536", "5174;echo bad"]) {
    const result = configRead(port)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("AUTHWORKS_E2E_LOCAL_PORT must be an integer")
  }
})

test("local Playwright config defaults to a local target", () => {
  const env: NodeJS.ProcessEnv = { ...process.env, AUTHWORKS_E2E_SUITE_KIND: "local" }
  delete env.AUTHWORKS_E2E_TARGET
  const result = spawnSync(
    "bun",
    ["-e", 'import config from "./playwright.config.ts"; console.log(JSON.stringify(config))'],
    { encoding: "utf8", env },
  )
  expect(result.status).toBe(0)
  expect(JSON.parse(result.stdout).use.baseURL).toBe("http://127.0.0.1:5174")
})

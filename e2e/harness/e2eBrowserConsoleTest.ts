import { test as base } from "@playwright/test"
import {
  type E2eApiPassthroughAllowance,
  type E2eInvalidResponseAllowance,
  e2eLocalApiGuardInstall,
} from "./e2eLocalApiGuardInstall.js"

/** Live suites talk to the real API; only local (mocked) suites run the unmocked-request / invalid-response guard. */
const e2eLocalApiGuardEnabled = process.env.AUTHWORKS_E2E_SUITE_KIND !== "live"

type E2eLocalApiGuardOptions = {
  /**
   * Unmocked API requests this spec may let through (set with `test.use`). Every entry needs a `reason`.
   * Without an entry, an API-prefixed request not answered by a `page.route` mock fails the test.
   */
  readonly e2eApiPassthroughAllowed: readonly E2eApiPassthroughAllowance[]
  /** UI client invalid-response diagnostics this spec triggers on purpose (set with `test.use`). */
  readonly e2eInvalidResponseAllowed: readonly E2eInvalidResponseAllowance[]
}

/** Console levels worth keeping for failure diagnostics; `log`/`info`/`debug` are always dropped. */
const e2eBrowserConsoleLevels = new Set(["error", "warning"])

/** Upper bound so a chatty page cannot balloon the failure report. */
const e2eBrowserConsoleLimit = 200

/**
 * Playwright `test` that records browser console errors and warnings for every page in the test's
 * context and prints them only when the test fails (or always with `AUTHWORKS_E2E_CONSOLE=1`).
 * Passing tests stay silent, so expected diagnostics such as mocked invalid-response logs do not
 * drown the run output.
 */
export const e2eBrowserConsoleTest = base.extend<
  { readonly browserConsoleCapture: undefined; readonly e2eLocalApiGuard: undefined } & E2eLocalApiGuardOptions
>({
  e2eApiPassthroughAllowed: [[], { option: true }],
  e2eInvalidResponseAllowed: [[], { option: true }],
  e2eLocalApiGuard: [
    async ({ baseURL, context, e2eApiPassthroughAllowed, e2eInvalidResponseAllowed }, use) => {
      if (!e2eLocalApiGuardEnabled) {
        await use(undefined)
        return
      }
      const guard = await e2eLocalApiGuardInstall(context, {
        baseOrigin: baseURL === undefined ? undefined : new URL(baseURL).origin,
        invalidResponseAllowed: e2eInvalidResponseAllowed,
        passthroughAllowed: e2eApiPassthroughAllowed,
      })
      await use(undefined)
      const violations = await guard.finish()
      if (violations.length > 0) throw new Error(`E2E local API guard:\n${violations.join("\n")}`)
    },
    { auto: true },
  ],
  browserConsoleCapture: [
    async ({ context }, use, testInfo) => {
      const lines: string[] = []
      let dropped = 0
      context.on("console", (message) => {
        if (!e2eBrowserConsoleLevels.has(message.type())) return
        if (lines.length >= e2eBrowserConsoleLimit) {
          dropped++
          return
        }
        lines.push(`[${message.type()}] ${message.text()}`)
      })
      context.on("weberror", (error) => {
        lines.push(`[pageerror] ${error.error().message}`)
      })
      await use(undefined)
      const failed = testInfo.status !== testInfo.expectedStatus
      if (lines.length === 0 || (!failed && process.env.AUTHWORKS_E2E_CONSOLE !== "1")) return
      const suffix = dropped > 0 ? `\n… ${dropped} more console message(s) dropped` : ""
      const body = `${lines.join("\n")}${suffix}`
      await testInfo.attach("browser-console", { body, contentType: "text/plain" })
      process.stderr.write(`\nBrowser console for "${testInfo.title}":\n${body}\n`)
    },
    { auto: true },
  ],
})

import { randomBytes } from "node:crypto"
import type { Page } from "@playwright/test"
import { e2eBrowserConsoleTest as base } from "./e2eBrowserConsoleTest.js"

type E2ePageErrorFixtures = {
  readonly pageErrors: Error[]
  readonly pageErrorsAllowed: boolean
}

function e2ePageErrorDescribe(error: Error): string {
  const message = error.message.length > 0 ? error.message : String(error)
  const stack = error.stack ?? String(error)
  return stack.includes(message) ? stack : `${message}\n${stack}`
}

function e2ePageErrorsCollect(page: Page, pageErrors: Error[]): void {
  page.on("pageerror", (error) => {
    pageErrors.push(error)
  })
  page.context().on("page", (popup) => {
    popup.on("pageerror", (error) => {
      pageErrors.push(error)
    })
  })
}

/**
 * Live local runs reach the harness server through a trusted proxy address (see
 * `e2eDevEnvironmentEnsure.ts`), so each test presents its own client IP. The per-IP password and
 * recovery rate limits then never leak between back-to-back tests or suites.
 */
function e2eTestClientIpCreate(): string {
  const bytes = randomBytes(3)
  return `10.${bytes[0]}.${bytes[1]}.${((bytes[2] ?? 0) % 254) + 1}`
}

const e2eTestClientIpPerTest =
  process.env.AUTHWORKS_E2E_SUITE_KIND === "live" && process.env.AUTHWORKS_E2E_TARGET === "local"

export const e2eTest = base.extend<E2ePageErrorFixtures>({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use) => {
    await use(
      e2eTestClientIpPerTest ? { ...extraHTTPHeaders, "x-forwarded-for": e2eTestClientIpCreate() } : extraHTTPHeaders,
    )
  },
  pageErrors: [
    async ({ browserName: _browserName }, use) => {
      await use([])
    },
    { scope: "test" },
  ],
  pageErrorsAllowed: [
    // Biome flags the empty destructuring pattern, but Playwright requires it.
    // biome-ignore lint/correctness/noEmptyPattern: Playwright fixture signature.
    async ({}, use) => {
      await use(false)
    },
    { scope: "test" },
  ],
  page: async ({ context, page, pageErrors, pageErrorsAllowed }, use) => {
    e2ePageErrorsCollect(page, pageErrors)
    void context
    await use(page)
    if (!pageErrorsAllowed && pageErrors.length > 0) {
      const details = pageErrors.map((error) => e2ePageErrorDescribe(error)).join("\n---\n")
      throw new Error(`Unexpected browser page error(s) (${pageErrors.length}):\n${details}`)
    }
  },
})

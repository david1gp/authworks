import { type ConsoleMessage, expect, type Locator, type Page } from "@playwright/test"
import * as v from "valibot"

/** One structured `authworks.api.error` console entry logged by the browser for a failed API call. */
export type LiveApiErrorLogEntry = {
  readonly code?: string
  readonly event?: string
  readonly method?: string
  readonly op?: string
  readonly path?: string
  readonly requestId?: string
  readonly status?: number
}

/** The JSON error body every API error carries (`error.requestId` echoes the `x-request-id` header). */
export const liveErrorBodySchema = v.looseObject({
  error: v.looseObject({
    code: v.string(),
    message: v.string(),
    requestId: v.optional(v.string()),
  }),
})

/** A request id the server echoes: the same pattern the server accepts for incoming ids. */
export const liveRequestIdPattern = /^[A-Za-z0-9._-]{8,128}$/

/**
 * Collects the browser's `authworks.api.error` console entries for a page. The entries arrive asynchronously (the
 * console argument is an object handle), so readers poll the returned array through `expect.poll`.
 */
export function liveApiErrorLogCollect(page: Page): LiveApiErrorLogEntry[] {
  const entries: LiveApiErrorLogEntry[] = []
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() !== "error") return
    void consoleEntryRead(message).then((entry) => {
      if (entry !== undefined) entries.push(entry)
    })
  })
  return entries
}

async function consoleEntryRead(message: ConsoleMessage): Promise<LiveApiErrorLogEntry | undefined> {
  const handle = message.args()[0]
  if (handle === undefined) return undefined
  const value: unknown = await handle.jsonValue().catch(() => undefined)
  if (typeof value !== "object" || value === null || !("event" in value)) return undefined
  if (value.event !== "authworks.api.error") return undefined
  return value as LiveApiErrorLogEntry
}

/** Waits until the browser has logged the failure for `requestId`, then returns that entry. */
export async function liveApiErrorLogEntryExpect(
  entries: readonly LiveApiErrorLogEntry[],
  requestId: string,
): Promise<LiveApiErrorLogEntry> {
  await expect.poll(() => entries.some((entry) => entry.requestId === requestId), { timeout: 15_000 }).toBe(true)
  const entry = entries.find((candidate) => candidate.requestId === requestId)
  if (entry === undefined) throw new Error(`No authworks.api.error entry for request ${requestId}.`)
  return entry
}

/**
 * The shared error detail (message is asserted by the caller) renders the error code and the request id in the
 * scope: `data-error-code` on the detail root, `data-request-id` on the copyable id.
 */
export async function liveActionErrorDetailExpect(
  scope: Locator,
  input: { readonly code: string; readonly requestId: string },
): Promise<void> {
  await expect(scope.locator(`[data-request-id="${input.requestId}"]`)).toBeVisible()
  await expect(scope.locator(`[data-error-code="${input.code}"]`)).toBeVisible()
}

/** Headline of an admin or account page; a refused action must leave it on screen. */
export async function livePageIntactExpect(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
  await expect(page.getByText("Something went wrong.", { exact: true })).toHaveCount(0)
}

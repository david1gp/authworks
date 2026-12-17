import { readFileSync } from "node:fs"
import { createResult, createResultError, type Result } from "#result"
import { e2eMailSinkBlockFind } from "./e2eMailSinkBlockFind.js"
import { e2eMailSinkLogPathGet } from "./e2eMailSinkLogPathGet.js"

type E2eMailSinkCodeWaitInput = {
  /** Byte offset from `e2eMailSinkCursorRead` taken before the mail was triggered. */
  readonly cursor: number
  /** Mail recipient address, exactly as the app sent it. */
  readonly recipient: string
  readonly timeoutMs?: number
}

const pollIntervalMs = 250
const defaultTimeoutMs = 20_000
// The console fallback logs the mail text as JSON, so the code follows the `code` key with a few
// quote, colon, or escape characters in between.
const codePattern = /code\W{1,8}(\d{6})/

/**
 * Polls the dev server log written after `cursor` until a mail to `recipient` carries a six-digit
 * one-time code, and returns that code. Read-only: nothing in the product is touched.
 */
export async function e2eMailSinkCodeWait(input: E2eMailSinkCodeWaitInput): Promise<Result<string>> {
  const op = "e2eMailSinkCodeWait"
  const path = e2eMailSinkLogPathGet()
  if (!path.success) return createResultError(op, path.errorMessage)
  const deadline = Date.now() + (input.timeoutMs ?? defaultTimeoutMs)
  while (Date.now() < deadline) {
    const block = e2eMailSinkBlockFind(logSince(path.data, input.cursor), input.recipient)
    const code = block === undefined ? undefined : codePattern.exec(block)?.[1]
    if (code !== undefined) return createResult(code)
    await new Promise<void>((resolve) => setTimeout(resolve, pollIntervalMs))
  }
  return createResultError(
    op,
    `No one-time code mail for ${input.recipient} appeared in the dev server log at ${path.data} within the timeout.`,
  )
}

function logSince(path: string, cursor: number): string {
  try {
    return readFileSync(path).subarray(cursor).toString("utf8")
  } catch {
    return ""
  }
}

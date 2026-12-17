import { readFileSync } from "node:fs"
import { createResult, createResultError, type Result } from "#result"
import { e2eMailSinkBlockFind } from "./e2eMailSinkBlockFind.js"
import { e2eMailSinkLinkExtract } from "./e2eMailSinkLinkExtract.js"
import { e2eMailSinkLogPathGet } from "./e2eMailSinkLogPathGet.js"

type E2eMailSinkLinkWaitInput = {
  /** Byte offset from `e2eMailSinkCursorRead` taken before the mail was triggered. */
  readonly cursor: number
  /** Mail recipient address, exactly as the app sent it. */
  readonly recipient: string
  /** Link path to extract, for example `/login/password/reset`. */
  readonly pathname: string
  readonly timeoutMs?: number
}

const pollIntervalMs = 250
const defaultTimeoutMs = 20_000

/**
 * Polls the dev server log written after `cursor` until a mail to `recipient` contains a link on
 * `pathname`, and returns that link. Read-only: nothing in the product is touched.
 */
export async function e2eMailSinkLinkWait(input: E2eMailSinkLinkWaitInput): Promise<Result<string>> {
  const op = "e2eMailSinkLinkWait"
  const path = e2eMailSinkLogPathGet()
  if (!path.success) return createResultError(op, path.errorMessage)
  const deadline = Date.now() + (input.timeoutMs ?? defaultTimeoutMs)
  while (Date.now() < deadline) {
    const logText = e2eMailSinkLogSince(path.data, input.cursor)
    const block = e2eMailSinkBlockFind(logText, input.recipient)
    const link = block === undefined ? undefined : e2eMailSinkLinkExtract(block, input.pathname)
    if (link !== undefined) return createResult(link)
    await new Promise<void>((resolve) => setTimeout(resolve, pollIntervalMs))
  }
  return createResultError(
    op,
    `No mail with a ${input.pathname} link for ${input.recipient} appeared in the dev server log at ${path.data} within the timeout.`,
  )
}

function e2eMailSinkLogSince(path: string, cursor: number): string {
  try {
    return readFileSync(path).subarray(cursor).toString("utf8")
  } catch {
    return ""
  }
}

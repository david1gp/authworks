import { statSync } from "node:fs"
import { createResult, createResultError, type Result } from "#result"
import { e2eMailSinkLogPathGet } from "./e2eMailSinkLogPathGet.js"

/**
 * Byte offset of the dev server log right now. Read it before triggering a mail, then pass it to
 * `e2eMailSinkLinkWait` so only mail written afterwards is considered.
 */
export function e2eMailSinkCursorRead(): Result<number> {
  const op = "e2eMailSinkCursorRead"
  const path = e2eMailSinkLogPathGet()
  if (!path.success) return createResultError(op, path.errorMessage)
  try {
    return createResult(statSync(path.data).size)
  } catch {
    // No log yet: the first mail starts at offset zero.
    return createResult(0)
  }
}

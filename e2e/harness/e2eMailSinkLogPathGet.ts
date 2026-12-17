import { join } from "node:path"
import { createResult, createResultError, type Result } from "#result"
import { e2eStateDirResolve } from "./e2eStateDirResolve.js"

/**
 * Path of the local dev server log. The E2E dev harness spawns the server with stdout and stderr
 * appended to `<stateDir>/dev/server.log`; with SMTP disabled, mail is written there by the console
 * fallback (`mail delivery disabled (dev)`), which is the mail sink for live E2E.
 */
export function e2eMailSinkLogPathGet(): Result<string> {
  const op = "e2eMailSinkLogPathGet"
  const stateDir = e2eStateDirResolve()
  if (!stateDir.success) return createResultError(op, stateDir.errorMessage)
  return createResult(join(stateDir.data, "dev", "server.log"))
}

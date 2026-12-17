import { readFileSync } from "node:fs"
import { join } from "node:path"
import { e2eStateDirResolve } from "./harness/e2eStateDirResolve.js"

/** The system secret the E2E dev harness wrote for this run; it never leaves the test process. */
export function liveDevSystemSecretRead(): string {
  const stateDir = e2eStateDirResolve()
  if (!stateDir.success) throw new Error(stateDir.errorMessage)
  const token = readFileSync(join(stateDir.data, "dev", "system-secret"), "utf8").trim()
  if (token.length === 0) throw new Error("liveDevSystemSecretRead: the dev system secret is empty.")
  return token
}

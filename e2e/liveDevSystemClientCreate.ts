import { readFileSync } from "node:fs"
import { join } from "node:path"
import { organizationApiClientCreate } from "../src/features/organizations/client/organizationApiClientCreate.js"
import { passwordApiClientCreate } from "../src/features/passwords/client/passwordApiClientCreate.js"
import { e2eStateDirResolve } from "./harness/e2eStateDirResolve.js"

/**
 * System-authorized API clients for live specs that need state the tenant API cannot set (a
 * forced password change, an organization login policy). The system secret is the one the E2E
 * dev harness wrote for this run; it never leaves the test process.
 */
export function liveDevSystemClientCreate(baseUrl: string) {
  const stateDir = e2eStateDirResolve()
  if (!stateDir.success) throw new Error(stateDir.errorMessage)
  const token = readFileSync(join(stateDir.data, "dev", "system-secret"), "utf8").trim()
  if (token.length === 0) throw new Error("liveDevSystemClientCreate: the dev system secret is empty.")
  return {
    organizations: organizationApiClientCreate({ baseUrl, token }),
    passwords: passwordApiClientCreate({ baseUrl, systemToken: token }),
  }
}

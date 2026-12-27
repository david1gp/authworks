import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { passwordLockoutAutomatic } from "../../passwords/server/passwordLockoutAutomatic.js"

type SessionUserAccessRetainedInput = {
  readonly realmId: string
  readonly user: { readonly deletedAt: number | null; readonly id: string; readonly state: string } | null | undefined
}

/**
 * The one rule for sessions and tokens that already exist: whether their user may keep using them.
 * A lockout from failed sign-in attempts, running or expired, blocks only new sign-ins, because anyone
 * who knows a login name can cause it. Administrator and unclear locks and every other state block both.
 * Never use this to start a sign-in or to accept a password or second factor.
 */
export function sessionUserAccessRetained(
  executor: StorageExecutor,
  input: SessionUserAccessRetainedInput,
): Result<boolean> {
  const user = input.user
  if (user === null || user === undefined || user.deletedAt !== null) return resultCreate(false)
  if (user.state === "active") return resultCreate(true)
  if (user.state !== "locked") return resultCreate(false)
  return passwordLockoutAutomatic(executor, { realmId: input.realmId, userId: user.id })
}

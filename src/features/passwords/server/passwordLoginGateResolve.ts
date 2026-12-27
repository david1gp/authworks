import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import type { UserRow } from "../../users/persistence/userTable.js"
import { passwordLoginRegistrationVerified } from "../domain/passwordLoginRegistrationVerified.js"
import { passwordLockoutExpired } from "./passwordLockoutExpired.js"

/**
 * Whether password sign-in to this account is rejected whatever password is given. It is decided without the
 * password, so that a rejection costs and records the same for a right and a wrong one.
 */
export function passwordLoginGateResolve(
  executor: StorageExecutor,
  input: { readonly now: number; readonly realmId: string; readonly user: UserRow },
): Result<"open" | "blocked" | "not_verified"> {
  const { now, realmId, user } = input
  if (user.state !== "active" && user.state !== "locked") return resultCreate("blocked")
  if (user.state === "locked") {
    const expired = passwordLockoutExpired(executor, { now, realmId, userId: user.id })
    if (!expired.success) return expired
    if (!expired.data) return resultCreate("blocked")
  }
  const otpLockout = otpLockoutRepositoryCreate(executor).otpLockoutGet(realmId, user.id)
  if (!otpLockout.success) return otpLockout
  const otpLockedUntil = otpLockout.data?.lockedUntil
  if (otpLockedUntil !== null && otpLockedUntil !== undefined && otpLockedUntil > now) return resultCreate("blocked")
  return resultCreate(passwordLoginRegistrationVerified(user) ? "open" : "not_verified")
}

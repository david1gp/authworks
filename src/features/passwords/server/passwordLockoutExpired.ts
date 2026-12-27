import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"
import { passwordLockoutAutomatic } from "./passwordLockoutAutomatic.js"

/**
 * The one rule for every sign-in method: whether a user in state `locked` was locked automatically
 * by failed sign-in attempts (see `passwordLockoutAutomatic`) and no such lockout is still running.
 * Anything unclear counts as still locked.
 */
export function passwordLockoutExpired(
  executor: StorageExecutor,
  input: { readonly now: number; readonly realmId: string; readonly userId: string },
): Result<boolean> {
  const lockout = passwordRepositoryCreate(executor).passwordLockoutGet(input.realmId, input.userId)
  if (!lockout.success) return lockout
  const lockedUntil = lockout.data?.lockedUntil
  if (lockedUntil !== null && lockedUntil !== undefined && lockedUntil > input.now) return resultCreate(false)
  const otpLockout = otpLockoutRepositoryCreate(executor).otpLockoutGet(input.realmId, input.userId)
  if (!otpLockout.success) return otpLockout
  const otpLockedUntil = otpLockout.data?.lockedUntil
  if (otpLockedUntil !== null && otpLockedUntil !== undefined && otpLockedUntil > input.now) return resultCreate(false)
  return passwordLockoutAutomatic(executor, input)
}

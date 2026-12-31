import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { passwordLockoutAutomatic } from "../../passwords/server/passwordLockoutAutomatic.js"

type SessionUserAccessRetainedInput = {
  readonly realmId: string
  readonly user: { readonly deletedAt: number | null; readonly id: string; readonly state: string } | null | undefined
}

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

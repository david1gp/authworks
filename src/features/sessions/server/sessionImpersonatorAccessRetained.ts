import { and, eq } from "drizzle-orm"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { realmBootstrapAdminTable } from "../../realms/persistence/realmBootstrapAdminTable.js"
import { userTable } from "../../users/persistence/userTable.js"
import { sessionUserAccessRetained } from "./sessionUserAccessRetained.js"

type SessionImpersonatorAccessRetainedInput = {
  readonly impersonatorId: string | null
  readonly realmId: string
}

/**
 * Whether the administrator behind an impersonation session may still use it. Sessions without an
 * impersonator pass, and so does the bootstrap administrator, who has no user account.
 */
export function sessionImpersonatorAccessRetained(
  executor: StorageExecutor,
  input: SessionImpersonatorAccessRetainedInput,
): Result<boolean> {
  if (input.impersonatorId === null) return resultCreate(true)
  const impersonator = executor
    .select({ deletedAt: userTable.deletedAt, id: userTable.id, state: userTable.state })
    .from(userTable)
    .where(and(eq(userTable.realmId, input.realmId), eq(userTable.id, input.impersonatorId)))
    .get()
  const retained = sessionUserAccessRetained(executor, { realmId: input.realmId, user: impersonator })
  if (!retained.success || retained.data) return retained
  const bootstrap = executor
    .select({ id: realmBootstrapAdminTable.adminId })
    .from(realmBootstrapAdminTable)
    .where(
      and(
        eq(realmBootstrapAdminTable.realmId, input.realmId),
        eq(realmBootstrapAdminTable.adminId, input.impersonatorId),
      ),
    )
    .get()
  return resultCreate(bootstrap !== undefined)
}

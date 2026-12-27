import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { oidcHashCreate } from "../domain/oidcHashCreate.js"
import { oidcRepositoryCreate } from "../persistence/oidcRepositoryCreate.js"

type OidcInteractionOrganizationContextGetOptions = {
  readonly database: StorageDatabase
  readonly handle: string
  readonly realmId: string
}

/** The organization a running interaction already belongs to; none for an unknown, completed or expired one. */
export function oidcInteractionOrganizationContextGet(
  options: OidcInteractionOrganizationContextGetOptions,
): Result<string | undefined> {
  const interaction = oidcRepositoryCreate(options.database.db).interactionGetByHandleHash(
    options.realmId,
    oidcHashCreate(options.handle),
  )
  if (!interaction.success) return interaction
  if (
    interaction.data === null ||
    interaction.data.completedAt !== null ||
    interaction.data.expiresAt <= options.database.runtime.now()
  )
    return resultCreate(undefined)
  return resultCreate(interaction.data.organizationId ?? undefined)
}

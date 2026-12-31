import type { Result } from "#result"
import type { RealmAdministrator } from "../../realms/public/realmAdministratorSchema.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"

export type DirectoryRealmAdministratorCandidate = {
  readonly alreadyAdmin: boolean
  readonly displayName: string
  readonly email: string
  readonly userId: string
  readonly userName: string
}

export type DirectoryRealmAdministratorsAdapter = {
  readonly administratorList: () => Promise<Result<readonly RealmAdministrator[]>>
  readonly administratorGrant: (userId: string) => Promise<Result<{ readonly administrator: RealmAdministrator }>>
  readonly administratorRevoke: (userId: string) => Promise<Result<{ readonly userId: string }>>
  readonly realmUserSearch: (search: string) => Promise<Result<readonly DirectoryEntry[]>>
}

export function directoryRealmAdministratorNameGet(admin: RealmAdministrator): string {
  return admin.user.displayName ?? admin.user.userName
}

export function directoryRealmAdministratorAddedByNameGet(
  administrators: readonly RealmAdministrator[],
  admin: RealmAdministrator,
): string {
  if (admin.createdBy === undefined) return "system"
  const granter = administrators.find((entry) => entry.userId === admin.createdBy)
  if (granter === undefined) return "system"
  return directoryRealmAdministratorNameGet(granter)
}

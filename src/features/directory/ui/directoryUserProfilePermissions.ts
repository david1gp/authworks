import type { AuthenticatedChipTone } from "../../../ui/authenticated/authenticatedChipTone.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import type { UserState } from "../../users/public/userStateSchema.js"

export type DirectoryUserProfileActor = {
  readonly organizationRoles: readonly OrganizationRoleId[]
  readonly realmAdministrator: boolean
}

export type DirectoryUserProfileTarget = {
  readonly realmAdministrator: boolean
  readonly roles: readonly OrganizationRoleId[] | undefined
}

const lifecycleChipTones: Record<UserState, AuthenticatedChipTone> = {
  active: "success",
  deleted: "danger",
  inactive: "warning",
  initial: "neutral",
  locked: "danger",
  suspended: "warning",
}

export function directoryUserProfileStateTone(state: UserState): AuthenticatedChipTone {
  return (lifecycleChipTones as Record<string, AuthenticatedChipTone>)[state] ?? "neutral"
}

export function directoryUserProfileStatusTone(state: UserState): AuthenticatedStatusTone {
  return (lifecycleChipTones as Record<string, AuthenticatedStatusTone>)[state] ?? "neutral"
}

const actorManagesOwners = (actor: DirectoryUserProfileActor): boolean =>
  actor.realmAdministrator || actor.organizationRoles.includes("owner")

const targetHasOwnerRole = (target: DirectoryUserProfileTarget): boolean => target.roles?.includes("owner") ?? false

export function directoryUserProfilePermissionsResolve(
  actor: DirectoryUserProfileActor,
  target: DirectoryUserProfileTarget,
): {
  readonly activate: boolean
  readonly assignRoles: boolean
  readonly delete: boolean
  readonly editProfile: boolean
  readonly grantRealmAdministrator: boolean
  readonly impersonate: boolean
  readonly manageOrganizationRole: boolean
  readonly manageProjectAssignments: boolean
  readonly revokeRealmAdministrator: boolean
  readonly setPassword: boolean
  readonly unlock: boolean
} {
  const managesTarget =
    actor.realmAdministrator ||
    (!target.realmAdministrator && actorManagesOwners(actor)) ||
    (!target.realmAdministrator && !targetHasOwnerRole(target) && actor.organizationRoles.includes("admin"))
  const lifecycle = managesTarget
  const organizationRole =
    managesTarget &&
    (actor.realmAdministrator || actor.organizationRoles.includes("owner") || actor.organizationRoles.includes("admin"))
  const mayGrantOwner = actorManagesOwners(actor)
  return {
    activate: lifecycle,
    assignRoles: managesTarget,
    delete: lifecycle,
    editProfile: managesTarget,
    grantRealmAdministrator: actor.realmAdministrator && !target.realmAdministrator,
    impersonate: managesTarget,
    manageOrganizationRole: organizationRole && (mayGrantOwner || !targetHasOwnerRole(target)),
    manageProjectAssignments: managesTarget,
    revokeRealmAdministrator: actor.realmAdministrator && target.realmAdministrator,
    setPassword: actor.realmAdministrator,
    unlock: lifecycle,
  }
}

import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { organizationRolesEncode } from "../domain/organizationRolesEncode.js"
import { organizationEventTypes } from "../events/organizationEventTypes.js"
import { organizationMembershipEventPayloadSchema } from "../events/organizationMembershipEventPayloadSchema.js"
import { organizationRepositoryCreate } from "../persistence/organizationRepositoryCreate.js"

type OrganizationMembershipBaseGrantOptions = {
  readonly commandIndex: number
  readonly correlationId: string
  readonly database: StorageTransaction
  readonly occurredAt: number
  readonly organizationId: string
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly userId: string
}

/**
 * Grants the base `member` role to a user who joined an organization by self-registration,
 * including a first sign-in with an external provider.
 * Runs inside the caller's transaction so the membership commits or rolls back with the user.
 */
export function organizationMembershipBaseGrant(options: OrganizationMembershipBaseGrantOptions): Result<void> {
  const op = "organizationMembershipBaseGrant"
  const roles = organizationRolesEncode(["member"])
  if (!roles.success) return roles
  const repository = organizationRepositoryCreate(options.database)
  const organization = repository.organizationGet(options.organizationId)
  if (!organization.success) return organization
  if (
    organization.data === null ||
    organization.data.realmId !== options.realmId ||
    organization.data.status !== "active"
  )
    return resultErrorCodedCreate(op, "The organization is not active or was not found.", "organizations.not-found")
  const existing = repository.organizationMembershipGetByOrganizationUser(options.organizationId, options.userId)
  if (!existing.success) return existing
  if (existing.data !== null)
    return resultErrorCodedCreate(
      op,
      "The user is already a member of this organization.",
      "organizations.already-exists",
    )
  const membershipId = uuidv7Create(options.runtime)
  const membership = repository.organizationMembershipCreate({
    createdAt: options.occurredAt,
    id: membershipId,
    realmId: options.realmId,
    organizationId: options.organizationId,
    roles: roles.data,
    updatedAt: options.occurredAt,
    userId: options.userId,
    version: 1,
  })
  if (!membership.success) return membership
  const payload = v.safeParse(organizationMembershipEventPayloadSchema, {
    membershipId,
    roles: ["member"],
    userId: options.userId,
  })
  if (!payload.success)
    return resultErrorCodedCreate(op, "The membership event payload is invalid.", "organizations.event-invalid")
  const event = storageEventAppend(
    options.database,
    {
      actorId: options.userId,
      aggregateId: membershipId,
      aggregateType: "organization_membership",
      aggregateVersion: 1,
      commandIndex: options.commandIndex,
      correlationId: options.correlationId,
      eventType: organizationEventTypes.membershipAdded,
      realmId: options.realmId,
      metadata: { source: "organizations" },
      occurredAt: options.occurredAt,
      payload: payload.output,
    },
    options.runtime,
  )
  if (!event.success) return event
  return resultCreate(undefined)
}

import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { organizationLoginPolicyResolve } from "../../organizations/actions/organizationLoginPolicyResolve.js"
import { organizationRepositoryCreate } from "../../organizations/persistence/organizationRepositoryCreate.js"
import { organizationMembershipBaseGrant } from "../../organizations/server/organizationMembershipBaseGrant.js"
import { zitadelMigrationSourceRecordRepositoryCreate } from "../persistence/zitadelMigrationSourceRecordRepositoryCreate.js"

type ZitadelMigrationHomeMembershipGrantOptions = {
  readonly commandIndex: number
  readonly correlationId: string
  readonly database: StorageDatabase
  readonly organizationId: string
  readonly realmId: string
  readonly sourceInstance: string
  readonly sourceUserId: string
  readonly transaction: StorageTransaction
  readonly userId: string
}

/** Grants a newly imported user the base membership where self-registration would be allowed. */
export function zitadelMigrationHomeMembershipGrant(
  options: ZitadelMigrationHomeMembershipGrantOptions,
): Result<"granted" | "already-member" | "organization-inactive" | "organization-unmatched" | "registration-closed"> {
  const repository = organizationRepositoryCreate(options.transaction)
  const organization = repository.organizationGet(options.organizationId)
  if (!organization.success) return organization
  if (organization.data === null || organization.data.realmId !== options.realmId)
    return resultCreate("organization-unmatched")
  if (organization.data.status !== "active") return resultCreate("organization-inactive")
  const existing = repository.organizationMembershipGetByOrganizationUser(options.organizationId, options.userId)
  if (!existing.success) return existing
  if (existing.data !== null) return resultCreate("already-member")
  const policy = organizationLoginPolicyResolve({
    database: options.database,
    executor: options.transaction,
    organizationId: options.organizationId,
    realmId: options.realmId,
  })
  if (!policy.success) return policy
  if (!policy.data.allowRegistration) return resultCreate("registration-closed")
  const now = options.database.runtime.now()
  const granted = organizationMembershipBaseGrant({
    commandIndex: options.commandIndex,
    correlationId: options.correlationId,
    database: options.transaction,
    occurredAt: now,
    organizationId: options.organizationId,
    realmId: options.realmId,
    runtime: options.database.runtime,
    userId: options.userId,
  })
  if (!granted.success) return granted
  const membership = repository.organizationMembershipGetByOrganizationUser(options.organizationId, options.userId)
  if (!membership.success) return membership
  if (membership.data === null) return resultCreate("already-member")
  // Its own entity type: the membership is not part of the snapshot, so reconciliation must never delete it.
  const stored = zitadelMigrationSourceRecordRepositoryCreate(options.transaction).sourceRecordUpsert({
    realmId: options.realmId,
    sourceInstance: options.sourceInstance,
    entityType: "organizationHomeMembership",
    sourceId: options.sourceUserId,
    destinationId: membership.data.id,
    sourceUpdatedAt: now,
  })
  if (!stored.success) return stored
  return resultCreate("granted")
}

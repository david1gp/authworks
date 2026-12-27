import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { userBulkRead } from "../../users/server/userBulkRead.js"
import { organizationEmailNormalize } from "../domain/organizationEmailNormalize.js"

type OrganizationInvitationSubjectValidateOptions = {
  readonly database: StorageExecutor
  readonly invitationEmail: string
  readonly realmId: string
  readonly userId: string
}

/**
 * Only an active user of the invitation's realm whose verified primary email is the invited one may answer an
 * invitation. Holding the token is not enough: administrators see the invitation link too.
 */
export function organizationInvitationSubjectValidate(
  options: OrganizationInvitationSubjectValidateOptions,
): Result<true> {
  const op = "organizationInvitationSubjectValidate"
  const users = userBulkRead({ database: options.database, realmId: options.realmId, userIds: [options.userId] })
  if (!users.success)
    return resultErrorCodedCreate(op, "The authenticated user could not be read.", "organizations.read-failed")
  const user = users.data[0]
  if (user === undefined || user.state !== "active" || user.deletedAt !== undefined)
    return resultErrorCodedCreate(
      op,
      "The authenticated user is not available in this realm.",
      "organizations.forbidden",
    )
  const email = organizationEmailNormalize(user.email)
  if (!email.success || email.data !== options.invitationEmail)
    return resultErrorCodedCreate(op, "The organization invitation is invalid.", "organizations.not-found")
  if (!user.emailVerified)
    return resultErrorCodedCreate(
      op,
      "Verify your email address before answering this invitation.",
      "organizations.forbidden",
    )
  return resultCreate(true)
}

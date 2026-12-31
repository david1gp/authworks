import type { Result } from "#result"
import type { SessionAssurance } from "../../sessions/public/sessionAssuranceSchema.js"
import type { User } from "../../users/public/userSchema.js"
import type { ImpersonationStartRequest } from "../public/impersonationStartRequestSchema.js"

export type ImpersonationAdminEligibility = {
  readonly actorId: string
  readonly actorLabel: string
  readonly assurance: SessionAssurance
  readonly nested: boolean
  readonly permitted: boolean
}

export type ImpersonationAdminSession = {
  readonly actorId: string
  readonly actorLabel: string
  readonly expiresAt: number
  readonly organizationId?: string
  readonly reason?: string
  readonly sessionId: string
  readonly startedAt: number
  readonly subjectId: string
  readonly subjectLabel: string
}

export type ImpersonationAdminOrganizationOption = { readonly id: string; readonly name: string }

export type ImpersonationAdminAdapter = {
  readonly activeGet: () => Promise<Result<ImpersonationAdminSession | null>>
  readonly eligibilityGet: () => Promise<Result<ImpersonationAdminEligibility>>
  readonly impersonationEnd: (
    sessionId: string,
  ) => Promise<Result<{ readonly ended: boolean; readonly sessionId: string }>>
  readonly impersonationStart: (input: ImpersonationStartRequest) => Promise<Result<ImpersonationAdminSession>>
  readonly organizationList: () => Promise<Result<readonly ImpersonationAdminOrganizationOption[]>>
  readonly userList: () => Promise<Result<readonly User[]>>
}

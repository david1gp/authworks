import type { ExternalIdentityCallbackFailure } from "./externalIdentityCallbackFailureSchema.js"
import type { ExternalIdentityProviderType } from "../public/externalIdentityProviderTypeSchema.js"

export type ExternalIdentityProviderIdentity = {
  readonly displayName?: string
  readonly email?: string
  /** Why a secondary request could not supply a verified email. Server-side only, for the failure record. */
  readonly emailFailure?: ExternalIdentityCallbackFailure
  readonly emailVerified: boolean
  readonly externalSubject: string
  readonly familyName?: string
  readonly givenName?: string
  readonly issuer?: string
  readonly nonce?: string
  readonly picture?: string
  readonly providerType: ExternalIdentityProviderType
  readonly username?: string
}

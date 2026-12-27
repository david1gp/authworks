import type { Result } from "#result"
import type { EmailOtpStartResponse } from "../../emailOtp/public/emailOtpStartResponseSchema.js"
import type { MfaChallengeResponse } from "../../mfa/public/mfaChallengeResponseSchema.js"
import type { MfaFactor } from "../../mfa/public/mfaFactorSchema.js"
import type { MfaTotpEnrollmentStartResponse } from "../../mfa/public/mfaTotpEnrollmentStartResponseSchema.js"
import type { OrganizationDiscoveryResponse } from "../../organizations/public/organizationDiscoveryResponseSchema.js"
import type { PasskeyAuthenticationStatus } from "../../passkeys/public/passkeyAuthenticationStatusSchema.js"
import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"
import type { WhatsappOtpResendResponse } from "../../whatsappOtp/public/whatsappOtpResendResponseSchema.js"
import type { WhatsappOtpStartResponse } from "../../whatsappOtp/public/whatsappOtpStartResponseSchema.js"
import type { LoginRecentAccount } from "../model/loginRecentAccountSchema.js"

export type LoginDiscovery = Extract<OrganizationDiscoveryResponse, { found: true }>

/** Result of any primary or second-factor authentication attempt in the hosted login. */
export type LoginAuthenticationOutcome = {
  readonly challenge?: MfaChallengeResponse
  /** Set when the credential itself must be rotated before the interaction can resume. */
  readonly passwordChangeRequired?: true
  readonly userId: string
}

/**
 * The complete set of side effects a hosted login page performs. The production adapter binds these
 * to cookie-mode browser clients; the demo adapter binds them to deterministic local fixtures.
 */
export type LoginAdapter = {
  readonly discover: () => Promise<Result<LoginDiscovery>>
  readonly emailOtpStart: (email: string) => Promise<Result<EmailOtpStartResponse>>
  readonly emailOtpVerify: (challengeId: string, code: string) => Promise<Result<LoginAuthenticationOutcome>>
  readonly interactionResume: () => void
  /**
   * Whether the server says the running authorization request only accepts a new sign-in (`prompt=login`,
   * `max_age`, a missing second factor); remembered accounts are not offered then, nor without an answer.
   * Without it (demo fixtures) they are always offered.
   */
  readonly interactionSignInRequired?: () => Promise<Result<boolean>>
  readonly logout: () => Promise<Result<{ readonly revoked: boolean }>>
  readonly mfaComplete: (token: string, code: string) => Promise<Result<LoginAuthenticationOutcome>>
  /**
   * Tracks the active login challenge token so token-scoped second factors can complete it. `enroll` marks a
   * challenge issued because MFA is required but no factor is enrolled: it only permits TOTP enrollment.
   */
  readonly mfaChallengeTokenSet?: (token: string, purpose?: "enroll") => void
  /**
   * Second factors the server reports as usable for the tracked login challenge, in the order to offer them.
   * Without it (demo fixtures) the organization policy provides the roster.
   */
  readonly mfaChallengeFactors?: () => Promise<Result<readonly MfaFactor[]>>
  /**
   * Optional MFA email transport. Production binds start, resend, verify, and enroll against the
   * tracked login challenge token: the challenge start delivers a code to the verified account
   * email, so enrolling and verifying share the same login-scoped contract.
   */
  readonly mfaEmailOtpEnroll?: () => Promise<Result<EmailOtpStartResponse>>
  readonly mfaEmailOtpResend?: (challengeId: string) => Promise<Result<EmailOtpStartResponse>>
  readonly mfaEmailOtpStart?: () => Promise<Result<EmailOtpStartResponse>>
  readonly mfaEmailOtpVerify?: (challengeId: string, code: string) => Promise<Result<LoginAuthenticationOutcome>>
  /**
   * Optional login-MFA passkey transport. Production binds it to the login-scoped MFA ceremony
   * endpoints keyed off the tracked login challenge token.
   */
  readonly mfaPasskeyAuthenticate?: (options?: {
    readonly statusSet?: (status: PasskeyAuthenticationStatus) => void
  }) => Promise<Result<LoginAuthenticationOutcome>>
  /**
   * TOTP setup. With an active enrollment challenge these use the challenge-token endpoints and confirming also
   * issues the session; otherwise they use the signed-in account session.
   */
  readonly mfaTotpEnrollConfirm: (enrollmentId: string, code: string) => Promise<Result<{ readonly confirmed: true }>>
  readonly mfaTotpEnrollStart: () => Promise<Result<MfaTotpEnrollmentStartResponse>>
  readonly passkeyAuthenticate: (options?: {
    readonly statusSet?: (status: PasskeyAuthenticationStatus) => void
  }) => Promise<Result<LoginAuthenticationOutcome>>
  readonly passkeySupported: () => boolean
  /**
   * Rotates a credential that the primary login flagged as required. Unauthenticated: the login
   * outcome's `userId` and the current password prove the caller, so no session exists yet.
   */
  readonly passwordChange: (
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) => Promise<Result<{ readonly changed: true }>>
  readonly passwordLogin: (identifier: string, password: string) => Promise<Result<LoginAuthenticationOutcome>>
  /** Public realm password policy used to validate new passwords before submission. */
  readonly passwordPolicy: () => Promise<Result<PasswordPolicy>>
  readonly providerStart: (providerId: string) => Promise<Result<{ readonly authorizationUrl: string }>>
  readonly recentAccounts: () => Promise<Result<readonly LoginRecentAccount[]>>
  readonly recentAccountResume: (sessionId: string) => Promise<Result<{ readonly resumed: true }>>
  readonly recoveryComplete: (token: string, newPassword: string) => Promise<Result<{ readonly changed: true }>>
  readonly recoveryRequest: (email: string) => Promise<Result<{ readonly accepted: true }>>
  readonly register: (input: {
    readonly displayName: string
    readonly email: string
    readonly password: string
    readonly userName: string
  }) => Promise<Result<{ readonly verificationRequired: true }>>
  readonly verifyEmail: (token: string) => Promise<Result<{ readonly email: string }>>
  /** WhatsApp remains optional until production and demo adapters bind its transport. */
  readonly whatsappOtpAvailable?: () => boolean
  readonly whatsappOtpResend?: (challengeId: string) => Promise<Result<WhatsappOtpResendResponse>>
  readonly whatsappOtpStart?: (phoneNumber: string) => Promise<Result<WhatsappOtpStartResponse>>
  readonly whatsappOtpVerify?: (challengeId: string, code: string) => Promise<Result<LoginAuthenticationOutcome>>
}

import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"

const loginServerErrorKeys: Readonly<Record<string, MessageKey>> = {
  "email-otp.rate-limited": "login.error.rateLimited",
  "email-otp.unauthorized": "login.error.codeInvalid",
  "mfa.enrollment-required": "login.error.mfaEnrollmentRequired",
  "mfa.factor-disabled": "login.mfa.factorUnavailable",
  "mfa.factor-unavailable": "login.mfa.factorUnavailable",
  "mfa.unauthorized": "login.error.codeInvalid",
  "passwords.policy-rejected": "login.recovery.policyRejected",
  "passwords.rate-limited": "login.error.rateLimited",
  "passwords.unauthorized": "login.error.credentialsInvalid",
  "sessions.organization-forbidden": "login.error.organizationAccessDenied",
  "whatsapp-otp.rate-limited": "login.error.rateLimited",
}

export function loginServerErrorKeyGet(code: string | undefined): MessageKey | undefined {
  if (code === undefined) return undefined
  return loginServerErrorKeys[code]
}

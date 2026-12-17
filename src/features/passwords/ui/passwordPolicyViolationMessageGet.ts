import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { PasswordPolicy } from "../public/passwordPolicySchema.js"
import { passwordPolicyViolationGet } from "../public/passwordPolicyViolationGet.js"

/**
 * The localized, rule-specific message for the first realm password rule that `password` breaks, or
 * `undefined` when it complies. Shared by every screen that sets a password (register, forced change,
 * account change) so they all say the same thing.
 */
export function passwordPolicyViolationMessageGet(password: string, policy: PasswordPolicy): string | undefined {
  const violation = passwordPolicyViolationGet(password, policy)
  if (violation === undefined) return undefined
  if (violation === "too-short")
    return messageTranslate("login.error.passwordTooShort", { minimumLength: policy.minimumLength })
  if (violation === "missing-uppercase") return messageTranslate("login.error.passwordMissingUppercase")
  if (violation === "missing-lowercase") return messageTranslate("login.error.passwordMissingLowercase")
  if (violation === "missing-number") return messageTranslate("login.error.passwordMissingNumber")
  return messageTranslate("login.error.passwordMissingSymbol")
}

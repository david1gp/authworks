import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { PasswordPolicy } from "../public/passwordPolicySchema.js"
import { passwordPolicyViolationGet } from "../public/passwordPolicyViolationGet.js"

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

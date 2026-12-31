import type { PasswordPolicy } from "./passwordPolicySchema.js"

export function passwordPolicyViolationGet(
  password: string,
  policy: PasswordPolicy,
): "too-short" | "missing-lowercase" | "missing-uppercase" | "missing-number" | "missing-symbol" | undefined {
  if (password.length < policy.minimumLength) return "too-short"
  if (policy.requireLowercase && !/[a-z]/.test(password)) return "missing-lowercase"
  if (policy.requireUppercase && !/[A-Z]/.test(password)) return "missing-uppercase"
  if (policy.requireNumber && !/[0-9]/.test(password)) return "missing-number"
  if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) return "missing-symbol"
  return undefined
}

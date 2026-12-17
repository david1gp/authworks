import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"

/**
 * Client-side pre-check of a new password against the realm policy. The server stays authoritative;
 * this only avoids a round trip and keeps the length message specific. `too-short` is reported
 * separately so the caller can quote the policy's minimum length.
 */
export function loginPasswordPolicyViolationGet(
  password: string,
  policy: PasswordPolicy,
): "too-short" | "rejected" | undefined {
  if (password.length < policy.minimumLength) return "too-short"
  if (policy.requireLowercase && !/[a-z]/.test(password)) return "rejected"
  if (policy.requireUppercase && !/[A-Z]/.test(password)) return "rejected"
  if (policy.requireNumber && !/[0-9]/.test(password)) return "rejected"
  if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) return "rejected"
  return undefined
}

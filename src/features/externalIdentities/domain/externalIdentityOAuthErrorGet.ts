import { externalIdentityOAuthErrorCodes } from "./externalIdentityOAuthErrorCodes.js"

/** Reduces an untrusted provider `error` value to a known OAuth error code or `unknown`. */
export function externalIdentityOAuthErrorGet(
  value: unknown,
): (typeof externalIdentityOAuthErrorCodes)[number] | "unknown" {
  return externalIdentityOAuthErrorCodes.find((code) => code === value) ?? "unknown"
}

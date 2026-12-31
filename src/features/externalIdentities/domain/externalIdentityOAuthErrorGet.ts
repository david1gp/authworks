import { externalIdentityOAuthErrorCodes } from "./externalIdentityOAuthErrorCodes.js"

export function externalIdentityOAuthErrorGet(
  value: unknown,
): (typeof externalIdentityOAuthErrorCodes)[number] | "unknown" {
  return externalIdentityOAuthErrorCodes.find((code) => code === value) ?? "unknown"
}

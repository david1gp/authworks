import { describe, expect, test } from "bun:test"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import { loginPasswordPolicyViolationGet } from "./loginPasswordPolicyViolationGet.js"

describe("loginPasswordPolicyViolationGet", () => {
  test("reports a password shorter than the realm minimum as too short", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 16 }
    expect(loginPasswordPolicyViolationGet("fifteen-chars-1", policy)).toBe("too-short")
    expect(loginPasswordPolicyViolationGet("sixteen-chars-12", policy)).toBeUndefined()
  })

  test("uses the fetched minimum instead of the eight-character default", () => {
    expect(loginPasswordPolicyViolationGet("12345678", passwordPolicyDefaults)).toBe("too-short")
    expect(loginPasswordPolicyViolationGet("12345678", { ...passwordPolicyDefaults, minimumLength: 8 })).toBeUndefined()
  })

  test("reports the specific case rule that a password misses", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 8, requireLowercase: true, requireUppercase: true }
    expect(loginPasswordPolicyViolationGet("LOWER-ONLY".toLowerCase(), policy)).toBe("missing-uppercase")
    expect(loginPasswordPolicyViolationGet("UPPER-ONLY", policy)).toBe("missing-lowercase")
  })

  test("rejects a password missing a required character class", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 8, requireNumber: true, requireSymbol: true }
    expect(loginPasswordPolicyViolationGet("NoDigitsHere!", policy)).toBe("missing-number")
    expect(loginPasswordPolicyViolationGet("NoSymbols123", policy)).toBe("missing-symbol")
    expect(loginPasswordPolicyViolationGet("Strong-Pass-1", policy)).toBeUndefined()
  })
})

import { describe, expect, test } from "bun:test"
import { passwordPolicyDefaults } from "./passwordPolicyDefaults.js"
import { passwordPolicyViolationGet } from "./passwordPolicyViolationGet.js"

describe("passwordPolicyViolationGet", () => {
  test("reports a password shorter than the realm minimum as too short", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 16 }
    expect(passwordPolicyViolationGet("fifteen-chars-1", policy)).toBe("too-short")
    expect(passwordPolicyViolationGet("sixteen-chars-12", policy)).toBeUndefined()
  })

  test("uses the fetched minimum instead of the eight-character default", () => {
    expect(passwordPolicyViolationGet("12345678", passwordPolicyDefaults)).toBe("too-short")
    expect(passwordPolicyViolationGet("12345678", { ...passwordPolicyDefaults, minimumLength: 8 })).toBeUndefined()
  })

  test("reports the specific case rule that a password misses", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 8, requireLowercase: true, requireUppercase: true }
    expect(passwordPolicyViolationGet("LOWER-ONLY".toLowerCase(), policy)).toBe("missing-uppercase")
    expect(passwordPolicyViolationGet("UPPER-ONLY", policy)).toBe("missing-lowercase")
  })

  test("rejects a password missing a required character class", () => {
    const policy = { ...passwordPolicyDefaults, minimumLength: 8, requireNumber: true, requireSymbol: true }
    expect(passwordPolicyViolationGet("NoDigitsHere!", policy)).toBe("missing-number")
    expect(passwordPolicyViolationGet("NoSymbols123", policy)).toBe("missing-symbol")
    expect(passwordPolicyViolationGet("Strong-Pass-1", policy)).toBeUndefined()
  })
})

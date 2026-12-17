import { describe, expect, test } from "bun:test"
import { loginEmailOtpChallengeIdSelect } from "./loginEmailOtpChallengeIdSelect.js"

describe("hosted login email OTP challenge ids", () => {
  test("accepts only UUID challenge ids", () => {
    const id = "0196f2a4-7c1e-7d3a-9b1f-2e4d6c8a0b12"
    expect(loginEmailOtpChallengeIdSelect(id)).toBe(id)
    expect(loginEmailOtpChallengeIdSelect(id.toUpperCase())).toBe(id.toUpperCase())
    expect(loginEmailOtpChallengeIdSelect("not-a-uuid")).toBeUndefined()
    expect(loginEmailOtpChallengeIdSelect(`${id}/../x`)).toBeUndefined()
    expect(loginEmailOtpChallengeIdSelect("")).toBeUndefined()
    expect(loginEmailOtpChallengeIdSelect(null)).toBeUndefined()
    expect(loginEmailOtpChallengeIdSelect(undefined)).toBeUndefined()
  })
})

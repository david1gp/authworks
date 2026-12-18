import { describe, expect, test } from "bun:test"
import { productionStepUpRefusalIs } from "./productionStepUpRefusalIs.js"

describe("step-up refusals", () => {
  test("session, organization and authorization assurance refusals ask for a stronger sign-in", () => {
    expect(productionStepUpRefusalIs({ code: "sessions.assurance-required" })).toBe(true)
    expect(productionStepUpRefusalIs({ code: "organizations.assurance-required" })).toBe(true)
    expect(productionStepUpRefusalIs({ code: "authorization.insufficient-assurance" })).toBe(true)
  })

  test("an ordinary forbidden or conflict refusal stays a plain refusal", () => {
    expect(productionStepUpRefusalIs({ code: "passwords.forbidden" })).toBe(false)
    expect(productionStepUpRefusalIs({ code: "organizations.conflict" })).toBe(false)
  })

  test("a refusal without a code is not a step-up refusal", () => {
    expect(productionStepUpRefusalIs({})).toBe(false)
  })
})

import { describe, expect, test } from "bun:test"
import { loginInteractionResumeUrlCreate } from "./loginInteractionResumeUrlCreate.js"

const handle = "a".repeat(43)
const resumePath = `/oauth2/authorize?interaction=${handle}`

describe("loginInteractionResumeUrlCreate", () => {
  test("omits return_to when the login URL carried none", () => {
    expect(loginInteractionResumeUrlCreate(handle, null)).toBe(resumePath)
    expect(loginInteractionResumeUrlCreate(handle, undefined)).toBe(resumePath)
    expect(loginInteractionResumeUrlCreate(handle, "")).toBe(resumePath)
  })

  test("forwards the server-issued resume path as return_to", () => {
    expect(loginInteractionResumeUrlCreate(handle, resumePath)).toBe(
      `${resumePath}&return_to=${encodeURIComponent(resumePath)}`,
    )
  })

  test("still sanitizes an unsafe return_to to the local fallback", () => {
    expect(loginInteractionResumeUrlCreate(handle, "https://evil.example/")).toBe(
      `${resumePath}&return_to=${encodeURIComponent("/account")}`,
    )
  })
})

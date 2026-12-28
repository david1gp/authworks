import { expect, test } from "bun:test"
import { zitadelProjectRolesTextMask } from "./zitadelProjectRolesTextMask.js"

test("plain addresses keep a hint and masking twice changes nothing", () => {
  const masked = zitadelProjectRolesTextMask("App of owner@example.com for editors")
  expect(masked).toBe("App of o***@e***.com for editors")
  expect(zitadelProjectRolesTextMask(masked)).toBe(masked)
})

test("unusual, quoted and adjacent addresses are masked entirely", () => {
  for (const value of [
    "synthetic'@example.invalid",
    "first@example.invalid,second@example.invalid",
    "<synthetic@example.invalid>",
    '"synthetic name"@example.invalid',
    '{"email":"synthetic@example.invalid"}',
    "synthetic@example.invalid@example.invalid",
  ])
    expect(zitadelProjectRolesTextMask(value)).toBe("***@***")
})

test("text without an address is unchanged", () => {
  expect(zitadelProjectRolesTextMask("App 'one', \"two\"")).toBe("App 'one', \"two\"")
})

import { expect, test } from "bun:test"
import { productionApiFetchLookupTtlGet } from "./productionApiFetchLookupTtlGet.js"

test("lookup endpoints keep a 60 s reuse window", () => {
  for (const pathname of [
    "/realms/r1",
    "/realms/r1/organizations",
    "/realms/r1/organization-roles",
    "/realms/r1/projects",
    "/realms/r1/projects/roles",
    "/realms/r1/organizations/o1/teams",
    "/realms/r1/organizations/o1/users/summary",
  ]) {
    expect(productionApiFetchLookupTtlGet(pathname)).toBe(60_000)
  }
})

test("detail, nested and session-scoped paths keep the 2 s window", () => {
  for (const pathname of [
    "/realms/r1/organizations/o1",
    "/realms/r1/organizations/o1/users",
    "/realms/r1/projects/p1",
    "/realms/r1/projects/p1/roles",
    "/realms/r1/users/u1",
    "/realms/r1/me/organizations",
    "/realms/r1/sessions/current",
  ]) {
    expect(productionApiFetchLookupTtlGet(pathname)).toBe(2_000)
  }
})

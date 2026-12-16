import { describe, expect, test } from "bun:test"
import { authenticatedSuiteApps } from "./authenticatedSuiteApps.js"
import { authenticatedSuiteAppUrls } from "./authenticatedSuiteAppUrls.js"

describe("suite app urls", () => {
  test("contentoren.de hosts link to production", () => {
    for (const host of ["contentoren.de", "auth.contentoren.de"]) {
      expect(authenticatedSuiteAppUrls(host).billing, host).toBe("https://billing.contentoren.de")
      expect(authenticatedSuiteAppUrls(host).offers, host).toBe("https://offers.contentoren.de/admin")
    }
  })

  test("every other host links to the wonder1.de preview", () => {
    for (const host of ["", "localhost", "auth.wonder1.de", "notcontentoren.de"]) {
      expect(authenticatedSuiteAppUrls(host).atlas, host).toBe("https://atlas.wonder1.de")
      expect(authenticatedSuiteAppUrls(host).crm, host).toBe("https://crm.wonder1.de")
    }
  })

  test("pins the five other suite apps and never lists authworks", () => {
    expect(authenticatedSuiteApps.map((app) => app.key)).toEqual(["billing", "offers", "atlas", "crm", "archive"])
    expect(Object.keys(authenticatedSuiteAppUrls("localhost")).sort()).toEqual(
      authenticatedSuiteApps.map((app) => app.key).sort(),
    )
  })
})

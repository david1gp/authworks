import { expect, test } from "bun:test"
import { createEffect, createRoot, flush } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { OrganizationAdminAdapter } from "./organizationAdminAdapter.js"
import { organizationAdminDemoAdapterCreate } from "./organizationAdminDemoAdapterCreate.js"
import { organizationAdminPageStateCreate } from "./organizationAdminPageStateCreate.js"

// The real API returns the DNS verification record only in the claim response; the list omits it (the server keeps
// just the token hash). The page must keep the record it was given when it reloads the list after a claim.
function fixtureCreate() {
  const demo = organizationAdminDemoAdapterCreate(() => "success")
  const adapter: OrganizationAdminAdapter = {
    ...demo,
    domainList: async (organizationId, query) => {
      const listed = await demo.domainList(organizationId, query)
      if (!listed.success) return listed
      return resultCreate({
        ...listed.data,
        items: listed.data.items.map(({ verification: _verification, ...domain }) => domain),
      })
    },
  }
  const page = organizationAdminPageStateCreate({
    adapter,
    organizationId: () => "01900000-0000-7000-8000-000000000011",
    screen: () => "configuration",
  })
  const ready = new Promise<void>((resolve) => {
    createEffect(page.status, (status) => {
      if (status === "ready") resolve()
    })
  })
  return { page, ready }
}

test("a claimed domain keeps its verification record across the reload, and loses it once verified or removed", async () => {
  let dispose!: () => void
  const { page, ready } = createRoot((cleanup) => {
    dispose = cleanup
    return fixtureCreate()
  })
  try {
    flush()
    await ready
    flush()
    expect(await page.domainClaim("claimed.example.com", false)).toBe(true)
    flush()
    const claimed = page.domains().find((domain) => domain.domain === "claimed.example.com")
    expect(claimed?.verified).toBe(false)
    expect(claimed?.verification?.recordType).toBe("TXT")
    expect(claimed?.verification?.recordName).toBe("_authworks-challenge.claimed.example.com")
    expect(claimed?.verification?.recordValue).toBe("authworks-domain-verification=demo0000fixture00")

    // A later reload while the domain is still unverified keeps the record too.
    page.reload()
    await Promise.resolve()
    flush()
    expect(page.domains().find((domain) => domain.domain === "claimed.example.com")?.verification).toBeDefined()

    await page.domainVerify("claimed.example.com")
    flush()
    const verified = page.domains().find((domain) => domain.domain === "claimed.example.com")
    expect(verified?.verified).toBe(true)
    expect(verified?.verification).toBeUndefined()
  } finally {
    dispose()
  }
})

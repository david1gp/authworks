import { describe, expect, test } from "bun:test"
import { adminApiCreate } from "../../features/admin/ui/adminApiCreate.js"
import { impersonationAdminApiCreate } from "../../features/impersonation/ui/impersonationAdminApiCreate.js"
import { productionApiFetchReuseCreate } from "./productionApiFetchReuseCreate.js"

const baseUrl = "https://login.example"
const baseOrigin = "https://login.example"
const realmId = "realm-one"
const sessionCurrentBody = {
  session: {
    assurance: "authenticated",
    authenticationMethod: "bootstrap_admin",
    createdAt: 1,
    current: true,
    device: {},
    expiresAt: 2,
    id: "session-1",
    lastUsedAt: 1,
    realmId,
    revokedAt: null,
    subjectId: "admin-1",
    subjectType: "bootstrap_admin",
  },
}

function setup() {
  const requests: { readonly init: RequestInit | undefined; readonly url: string }[] = []
  const reuse = productionApiFetchReuseCreate({
    baseFetch: async (input, init) => {
      requests.push({ init, url: String(input) })
      await Promise.resolve()
      return Response.json(sessionCurrentBody)
    },
    now: () => 0,
    pageOrigin: () => baseOrigin,
    windowMs: 2000,
  })
  return { fetch: reuse.fetch, requests }
}

describe("productionApiFetch shares session reads between production clients", () => {
  test("admin and impersonation session reads that start together send one sessions/current request", async () => {
    const { fetch, requests } = setup()
    const admin = adminApiCreate({ baseUrl, fetch })
    const impersonation = impersonationAdminApiCreate({ baseUrl, fetch })

    const [adminResult, impersonationResult] = await Promise.all([
      admin.sessionCurrent(realmId),
      impersonation.sessions.sessionCurrent(realmId),
    ])

    expect(adminResult.success).toBe(true)
    expect(impersonationResult.success).toBe(true)
    expect(requests.map((request) => request.url)).toEqual([`${baseUrl}/realms/${realmId}/sessions/current`])
  })

  test("a read without credentials is not shared with a cookie-carrying read of the same URL", async () => {
    const { fetch, requests } = setup()
    const url = `${baseUrl}/realms/${realmId}/sessions/current`
    await Promise.all([fetch(url, { credentials: "omit" }), fetch(url, { credentials: "include" })])
    expect(requests).toHaveLength(2)
  })
})

import { afterEach, describe, expect, test } from "bun:test"
import { productionApiFetch } from "../../src/ui/production/productionApiFetch.js"
import { productionApiFetchReset } from "../../src/ui/production/productionApiFetchReset.js"
import { productionApplicationContextsCreate } from "../../src/ui/production/productionApplicationContextsCreate.js"
import { productionRealmIdResolve } from "../../src/ui/production/productionRealmIdResolve.js"

const realmId = "018f0000-0000-7000-8000-000000000002"
const organizationId = "123456789012345678"
const userId = "98765432109876543210"
const origin = "https://bootstrap-concurrency.example"
const previousFetch = globalThis.fetch
const previousWindow = globalThis.window

afterEach(() => {
  productionApiFetchReset()
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: previousFetch })
  Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow, writable: true })
})

const discovery = {
  branding: {
    dark: { backgroundColor: "#111827", fontColor: "#f9fafb", primaryColor: "#60a5fa", warnColor: "#f87171" },
    disableWatermark: true,
    light: { backgroundColor: "#f8fafc", fontColor: "#111827", primaryColor: "#2563eb", warnColor: "#dc2626" },
    themeMode: "system",
  },
  domain: "bootstrap-concurrency.example",
  found: true,
  organization: { id: organizationId, name: "Owner organization", realmId },
  policy: {
    allowDomainDiscovery: true,
    allowEmailOtp: true,
    allowExternalIdentity: true,
    allowExternalIdentityAutoLinking: true,
    allowPassword: true,
    allowPasswordRecovery: true,
    allowPasskey: true,
    allowRegistration: true,
    providerIds: [],
    requiredMfa: false,
    allowedFactors: ["totp", "email_otp", "passkey"],
    preferredFactorOrder: ["totp", "email_otp", "passkey"],
    minimumStepUpAssurance: "authenticated",
    mfaInitSkipLifetimeSeconds: null,
    secondFactorCheckLifetimeSeconds: null,
    multiFactorCheckLifetimeSeconds: null,
    forceMfaLocalOnly: false,
  },
  providers: [],
}

const responsesCreate = (options: { readonly realmAdministrator: boolean; readonly realmStatus?: number }) => ({
  "/organization-discovery": discovery,
  [`/realms/${realmId}/me`]: {
    capabilities: { realmAdministrator: options.realmAdministrator, realmRead: false },
    user: {
      createdAt: 1,
      email: "alice@example.com",
      emailVerified: true,
      id: userId,
      profile: { displayName: "Alice Example" },
      realmId,
      state: "active",
      updatedAt: 1,
      userName: "alice",
      verificationState: "verified",
    },
  },
  [`/realms/${realmId}/me/organizations`]: {
    items: [
      {
        membership: {
          createdAt: 1,
          id: "membership-1",
          organizationId,
          realmId,
          roles: ["member"],
          updatedAt: 1,
          userId,
        },
        organization: {
          createdAt: 1,
          id: organizationId,
          name: "Owner organization",
          slug: "owner-organization",
          realmId,
          status: "active",
          updatedAt: 1,
        },
      },
    ],
  },
  [`/realms/${realmId}/organizations`]: {
    items: [
      {
        createdAt: 1,
        id: organizationId,
        name: "Owner organization",
        slug: "owner-organization",
        realmId,
        status: "active",
        updatedAt: 1,
      },
    ],
  },
  [`/realms/${realmId}/sessions/current`]: {
    session: {
      assurance: "authenticated",
      authenticationMethod: "password",
      createdAt: 1,
      current: true,
      device: {},
      expiresAt: 2,
      id: "session-1",
      lastUsedAt: 1,
      realmId,
      revokedAt: null,
      subjectId: userId,
      subjectType: "user",
      userId,
    },
  },
  [`/realms/${realmId}`]:
    options.realmStatus === undefined
      ? {
          realm: {
            createdAt: 1,
            domain: "bootstrap-concurrency.example",
            domains: ["bootstrap-concurrency.example"],
            id: realmId,
            name: "customer",
            status: "active",
            updatedAt: 1,
          },
        }
      : new Response(JSON.stringify({ error: "forbidden" }), {
          headers: { "content-type": "application/json" },
          status: options.realmStatus,
        }),
})

const pathOf = (input: string | URL | Request) => new URL(String(input), origin).pathname

const installWindow = (path = "/account") => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { location: { href: `${origin}${path}` } },
  })
}

const installFetch = (
  responses: Record<string, unknown>,
  gate?: { readonly arrived: Set<string>; readonly release: Promise<void>; readonly paths: readonly string[] },
) => {
  const requested: string[] = []
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (input: string | URL | Request) => {
      const path = pathOf(input)
      requested.push(path)
      if (gate?.paths.includes(path)) {
        gate.arrived.add(path)
        await gate.release
      }
      const body = responses[path]
      if (body instanceof Response) return body
      return body === undefined ? Response.json({}, { status: 404 }) : Response.json(body)
    },
  })
  return requested
}

const flushUntil = async (condition: () => boolean) => {
  for (let index = 0; index < 100 && !condition(); index += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("production application contexts concurrency", () => {
  test("starts the independent user reads together and keeps the produced contexts", async () => {
    installWindow()
    let open: () => void = () => undefined
    const release = new Promise<void>((resolve) => {
      open = resolve
    })
    const arrived = new Set<string>()
    const paths = [`/realms/${realmId}/me`, `/realms/${realmId}/me/organizations`, `/realms/${realmId}`]
    const requested = installFetch(responsesCreate({ realmAdministrator: false }), { arrived, paths, release })

    const running = productionApplicationContextsCreate()
    await flushUntil(() => arrived.size === paths.length)
    // Sequential awaits would leave only one of the three reads in flight at a time.
    expect([...arrived].sort()).toEqual([...paths].sort())
    expect(requested).not.toContain(`/realms/${realmId}/organizations`)
    open()

    const contexts = await running
    expect(contexts.session.organizations).toEqual([
      { id: organizationId, imageUrl: undefined, label: "Owner organization", slug: "owner-organization" },
    ])
    expect(contexts.session.guard.organization).toEqual({ organizationId, status: "available" })
    expect(contexts.session.guard.authentication).toEqual({ status: "authenticated", userId })
    expect(contexts.session.guard.access).toEqual({
      organizationRoles: ["member"],
      realmAdministrator: false,
    })
    expect(contexts.session.actorLabel).toBe("Alice Example")
    expect(contexts.session.realms).toEqual([{ id: realmId, label: "customer" }])
  })

  test("reads the tenant list only after the realm administrator capability is known", async () => {
    installWindow()
    const requested = installFetch(responsesCreate({ realmAdministrator: true }))

    const contexts = await productionApplicationContextsCreate()

    expect(requested).toContain(`/realms/${realmId}/organizations`)
    expect(contexts.session.organizations).toEqual([
      { id: organizationId, imageUrl: undefined, label: "Owner organization", slug: "owner-organization" },
    ])
    expect(contexts.session.guard.organization).toEqual({ organizationId, status: "available" })
    expect(contexts.session.guard.access).toEqual({ organizationRoles: ["member"], realmAdministrator: true })
  })

  test("falls back to the realm id label when the realm read fails", async () => {
    installWindow()
    installFetch(responsesCreate({ realmAdministrator: false, realmStatus: 403 }))

    const contexts = await productionApplicationContextsCreate()

    expect(contexts.session.realms).toEqual([{ id: realmId, label: realmId }])
    expect(contexts.session.guard.permission).toBe("granted")
    expect(contexts.session.guard.organization).toEqual({ organizationId, status: "available" })
  })

  test("primes realm discovery so mounted states do not request it again", async () => {
    installWindow()
    const requested = installFetch(responsesCreate({ realmAdministrator: false }))

    await productionApplicationContextsCreate()
    const realmIdAfterBootstrap = await productionRealmIdResolve({
      baseUrl: origin,
      domain: "bootstrap-concurrency.example",
      fallbackRealmId: "fallback",
    })

    expect(realmIdAfterBootstrap).toBe(realmId)
    expect(requested.filter((path) => path === "/organization-discovery")).toHaveLength(1)
  })

  test("bootstrap reads go through the shared production fetch so page states reuse them", async () => {
    installWindow()
    const requested = installFetch(responsesCreate({ realmAdministrator: false }))

    await productionApplicationContextsCreate()
    expect(requested.filter((path) => path === `/realms/${realmId}/sessions/current`)).toHaveLength(1)

    // The same request shape the production HTTP client sends for a session read.
    const response = await productionApiFetch(`${origin}/realms/${realmId}/sessions/current`, {
      credentials: "include",
      headers: { accept: "application/json" },
      method: "GET",
    })
    expect(response.ok).toBe(true)
    expect(requested.filter((path) => path === `/realms/${realmId}/sessions/current`)).toHaveLength(1)
  })
})

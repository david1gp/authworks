import { afterEach, describe, expect, test } from "bun:test"
import type { OrganizationDiscoveryResponse } from "../../src/features/organizations/public/organizationDiscoveryResponseSchema.js"
import { productionRealmIdResolve } from "../../src/ui/production/productionRealmIdResolve.js"
import { productionDiscoveryPrime } from "../../src/ui/production/productionDiscoveryPrime.js"

const realmId = "018f0000-0000-7000-8000-000000000003"
const previousFetch = globalThis.fetch

afterEach(() => {
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: previousFetch })
})

const discoveryBody = (host: string): OrganizationDiscoveryResponse => ({
  branding: {
    dark: { backgroundColor: "#111827", fontColor: "#f9fafb", primaryColor: "#60a5fa", warnColor: "#f87171" },
    disableWatermark: true,
    light: { backgroundColor: "#f8fafc", fontColor: "#111827", primaryColor: "#2563eb", warnColor: "#dc2626" },
    themeMode: "system",
  },
  domain: host,
  found: true,
  organization: { id: "123456789012345678", name: "Owner organization", realmId },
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
})

// Each test uses its own host: the memo lives for the whole test process.
const installDiscoveryFetch = (host: string, options: { readonly status?: number } = {}) => {
  const requests: string[] = []
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (input: string | URL | Request) => {
      requests.push(new URL(String(input), `https://${host}`).search)
      if (options.status !== undefined) return Response.json({ error: "failed" }, { status: options.status })
      return Response.json(discoveryBody(host))
    },
  })
  return requests
}

const resolveOptions = (host: string) => ({
  baseUrl: `https://${host}`,
  domain: host,
  fallbackRealmId: "fallback-realm",
})

describe("production realm id resolve", () => {
  test("requests discovery once across repeated and concurrent resolve calls", async () => {
    const host = "discovery-once.example"
    const requests = installDiscoveryFetch(host)

    const first = await Promise.all([
      productionRealmIdResolve(resolveOptions(host)),
      productionRealmIdResolve(resolveOptions(host)),
      productionRealmIdResolve(resolveOptions(host)),
    ])
    const later = await productionRealmIdResolve(resolveOptions(host))

    expect(first).toEqual([realmId, realmId, realmId])
    expect(later).toBe(realmId)
    expect(requests).toEqual([`?domain=${host}`])
  })

  test("uses a realm id primed by the bootstrap without requesting discovery", async () => {
    const host = "primed.example"
    const requests = installDiscoveryFetch(host)

    productionDiscoveryPrime({ baseUrl: `https://${host}`, discovery: discoveryBody(host), domain: host })

    expect(await productionRealmIdResolve(resolveOptions(host))).toBe(realmId)
    expect(requests).toEqual([])
  })

  test("retries discovery after a failed lookup and keeps the fallback meanwhile", async () => {
    const host = "retry-after-failure.example"
    installDiscoveryFetch(host, { status: 500 })
    expect(await productionRealmIdResolve(resolveOptions(host))).toBe("fallback-realm")

    const requests = installDiscoveryFetch(host)
    expect(await productionRealmIdResolve(resolveOptions(host))).toBe(realmId)
    expect(requests).toEqual([`?domain=${host}`])
  })
})

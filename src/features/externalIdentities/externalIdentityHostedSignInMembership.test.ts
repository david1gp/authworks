import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { resultCreate } from "../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../platform/testkit/platformTestkitCreate.js"
import { mailDeliveryPortFakeCreate } from "../email/domain/mailDeliveryPortFakeCreate.js"
import { emailPreviewFooterFixture } from "../email/fixtures/emailPreviewFooterFixture.js"
import type { LoginDiscovery } from "../login/ui/loginAdapter.js"
import { loginApiCreate } from "../login/ui/loginApiCreate.js"
import { loginProductionAdapterCreate } from "../login/ui/loginProductionAdapterCreate.js"
import { oidcClientCreate } from "../oidc/actions/oidcClientCreate.js"
import { oidcHashCreate } from "../oidc/domain/oidcHashCreate.js"
import { oidcRepositoryCreate } from "../oidc/persistence/oidcRepositoryCreate.js"
import { oidcSigningKeyCreate } from "../oidc/actions/oidcSigningKeyCreate.js"
import { organizationCreate } from "../organizations/actions/organizationCreate.js"
import { organizationDomainRealmSeed } from "../organizations/actions/organizationDomainRealmSeed.js"
import { organizationLifecycleSet } from "../organizations/actions/organizationLifecycleSet.js"
import { organizationLoginPolicySet } from "../organizations/actions/organizationLoginPolicySet.js"
import { organizationRepositoryCreate } from "../organizations/persistence/organizationRepositoryCreate.js"
import { realmCreate } from "../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../realms/domain/realmSystemContextCreate.js"
import { externalIdentityProviderCreate } from "./actions/externalIdentityProviderCreate.js"
import { externalIdentityProviderDisable } from "./actions/externalIdentityProviderDisable.js"
import { externalIdentityProviderUpdate } from "./actions/externalIdentityProviderUpdate.js"
import type { ExternalIdentityProviderPort } from "./domain/externalIdentityProviderPort.js"

const redirectUri = "https://client.example/callback"
const systemSecret = "hosted-provider-membership-secret"
const email = "hosted-provider-user@example.com"
const context = realmSystemContextCreate()
// Runs while the provider exchange is pending, so a test can change state between the two reads.
let exchangeInterrupt: (() => void) | undefined

const providerPort: ExternalIdentityProviderPort = {
  authorizationUrlCreate(_configuration, input) {
    return resultCreate(`https://provider.example/authorize?state=${encodeURIComponent(input.state)}`)
  },
  async callbackExchange(_configuration, input) {
    await Promise.resolve()
    exchangeInterrupt?.()
    return Promise.resolve(
      resultCreate({
        displayName: "Hosted Provider User",
        email,
        emailVerified: true,
        externalSubject: "hosted-provider-subject",
        ...(input.nonce === undefined ? {} : { nonce: input.nonce }),
        providerType: "google",
        username: "hosted-provider-user",
      }),
    )
  },
}

/** A composed server and one browser that runs the hosted login's real adapter and API client against it. */
async function withHostedLogin(domain: string, operation: (fixture: HostedLogin) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-hosted-membership-"))
  const testkit = platformTestkitCreate()
  const databasePath = join(directory, "authworks.sqlite")
  const opened = storageDatabaseOpen(databasePath, testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  const globals = globalThis as unknown as Record<string, unknown>
  const previousFetch = globalThis.fetch
  const previousLocation = globals.location
  let stop = () => {}
  try {
    const fixture = hostedLoginCreate(domain, databasePath, opened.data, testkit)
    stop = fixture.stop
    await operation(fixture)
  } finally {
    exchangeInterrupt = undefined
    globalThis.fetch = previousFetch
    globals.location = previousLocation
    stop()
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

type HostedLogin = ReturnType<typeof hostedLoginCreate>

function hostedLoginCreate(
  domain: string,
  databasePath: string,
  database: StorageDatabase,
  testkit: ReturnType<typeof platformTestkitCreate>,
) {
  const origin = `https://${domain}`
  const realm = realmCreate({ context, database, input: { domain, name: "Hosted membership" } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const organizationSeed = (name: string) => {
    const created = organizationCreate({ context, database, input: { name }, realmId })
    if (!created.success) throw new Error(created.errorMessage)
    return created.data.organization.id
  }
  const organizationId = organizationSeed("Acme")
  const seeded = organizationDomainRealmSeed({ context, database, domain, organizationId, realmId })
  if (!seeded.success) throw new Error(seeded.errorMessage)
  const provider = externalIdentityProviderCreate({
    context,
    database,
    encryptionSecret: systemSecret,
    input: {
      allowAccountCreation: true,
      clientId: "external-client",
      clientSecret: "external-secret",
      displayName: "Google",
      redirectUri: `${origin}/callback`,
      type: "google",
    },
    realmId,
  })
  if (!provider.success) throw new Error(provider.errorMessage)
  const providerId = provider.data.provider.id
  const client = oidcClientCreate({
    context,
    database,
    input: { clientType: "confidential", name: "Client", redirectUris: [redirectUri], trusted: true },
    realmId,
  })
  if (!client.success) throw new Error(client.errorMessage)
  const key = oidcSigningKeyCreate({ context, database, encryptionSecret: systemSecret, realmId })
  if (!key.success) throw new Error(key.errorMessage)
  const codes: string[] = []
  const app = serverApplicationCreate({
    browserMode: true,
    databasePath,
    emailGenerator: {
      baseUrl: "https://email-generator.example.test",
      fetch: async (input, init) => {
        const body = (await new Request(input instanceof Request ? input : String(input), init).json()) as {
          code?: unknown
        }
        codes.push(String(body.code))
        return Response.json({ html: "<main></main>", subject: "Code", text: "Code" })
      },
      footer: emailPreviewFooterFixture,
    },
    externalIdentityProviderPorts: { google: providerPort },
    mailDelivery: mailDeliveryPortFakeCreate().port,
    publicOrigin: origin,
    runtime: testkit.runtime,
    systemSecret,
  })
  if (!app.success) throw new Error(app.errorMessage)

  const cookies = new Map<string, string>()
  const browserFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input instanceof Request ? input : new URL(input, origin), init)
    const headers = new Headers(request.headers)
    headers.set("host", domain)
    if (request.method !== "GET") headers.set("origin", origin)
    if (cookies.size > 0) headers.set("cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "))
    const response = await app.data.request(new Request(request, { headers }))
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";")
      const separator = pair.indexOf("=")
      const value = pair.slice(separator + 1)
      if (value === "") cookies.delete(pair.slice(0, separator))
      else cookies.set(pair.slice(0, separator), value)
    }
    return response
  }
  let providerUrl = ""
  globalThis.fetch = browserFetch as typeof fetch
  Object.assign(globalThis, {
    location: {
      assign: (url: string) => {
        providerUrl = url
      },
    },
  })

  const api = loginApiCreate({ baseUrl: origin, fetch: browserFetch })
  const loginPageAdapterOpen = async (interaction?: string) => {
    let discovery: LoginDiscovery | undefined
    const adapter = loginProductionAdapterCreate({
      api,
      discovery: () => discovery,
      discoverySet: (found) => {
        discovery = found
      },
      domain,
      interactionHandle: () => interaction,
      interactionResume: () => {},
    })
    expect((await adapter.discover()).success).toBe(true)
    return adapter
  }
  const providerReturn = () =>
    browserFetch(
      `${origin}/realms/${realmId}/external-identity/${providerId}/callback?code=provider-code&state=${encodeURIComponent(
        new URL(providerUrl).searchParams.get("state") ?? "",
      )}`,
      { headers: { accept: "text/html" }, redirect: "manual" },
    )
  const interactionOpen = async () => {
    const response = await browserFetch(
      `${origin}/oauth2/authorize?${new URLSearchParams({
        client_id: client.data.client.id,
        code_challenge: createHash("sha256").update("v".repeat(64)).digest("base64url"),
        code_challenge_method: "S256",
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid",
        state: "hosted-state",
      })}`,
      { headers: { accept: "text/html" }, redirect: "manual" },
    )
    expect(response.status).toBe(302)
    return new URL(response.headers.get("location") ?? "", origin).searchParams.get("interaction") ?? ""
  }
  const memberships = (membershipOrganizationId = organizationId) => {
    const listed = organizationRepositoryCreate(database.db).organizationMembershipList(membershipOrganizationId)
    if (!listed.success) throw new Error(listed.errorMessage)
    return listed.data.map((membership) => ({
      roles: JSON.parse(membership.roles) as string[],
      userId: membership.userId,
    }))
  }
  const count = (table: string) =>
    (database.sqlite.query(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number }).total
  const interactionResume = async (returned: Response) => {
    const resumed = await browserFetch(returned.headers.get("location") ?? "", {
      headers: { accept: "text/html" },
      redirect: "manual",
    })
    return new URL(resumed.headers.get("location") ?? "", origin)
  }
  // A later sign-in comes from a browser without the earlier session.
  const browserReset = () => cookies.clear()
  return {
    api,
    browserReset,
    codes,
    count,
    database,
    interactionOpen,
    interactionResume,
    loginPageAdapterOpen,
    memberships,
    organizationId,
    organizationSeed,
    providerId,
    providerReturn,
    realmId,
    stop: app.data.stop,
    testkit,
  }
}

test("a Google account created through the hosted login can sign out and sign in again with an email code", async () => {
  await withHostedLogin("hosted-membership.example.com", async (fixture) => {
    const page = await fixture.loginPageAdapterOpen()
    expect((await page.providerStart(fixture.providerId)).success).toBe(true)
    const returned = await fixture.providerReturn()
    expect(returned.headers.get("location")).toBe("/account")
    const member = fixture.memberships()[0]
    expect(member?.roles).toEqual(["member"])

    expect((await page.logout()).success).toBe(true)
    fixture.testkit.advance(60_000)

    const again = await fixture.loginPageAdapterOpen()
    const started = await again.emailOtpStart(email)
    expect(started.success).toBe(true)
    if (!started.success) return
    await new Promise((resolve) => setTimeout(resolve, 0))
    const verified = await again.emailOtpVerify(started.data.challengeId, fixture.codes.at(-1) ?? "")
    expect(verified).toMatchObject({ data: { userId: member?.userId }, success: true })
    expect(fixture.memberships()).toHaveLength(1)
  })
})

test("a provider start that omits the organization uses the one the OIDC request already has", async () => {
  await withHostedLogin("hosted-interaction.example.com", async (fixture) => {
    const interaction = await fixture.interactionOpen()
    const page = await fixture.loginPageAdapterOpen(interaction)
    expect((await page.providerStart(fixture.providerId)).success).toBe(true)

    // Started again without naming the organization: the second sign-in replaces the first one.
    const restarted = await fixture.api.providerStart(fixture.realmId, fixture.providerId, { interaction })
    expect(restarted.success).toBe(true)
    if (!restarted.success) return
    globalThis.location.assign(restarted.data.authorizationUrl)
    const resumed = await fixture.interactionResume(await fixture.providerReturn())
    expect(`${resumed.origin}${resumed.pathname}`).toBe(redirectUri)
    expect(resumed.searchParams.get("code")).toBeTruthy()
    expect(fixture.memberships()).toHaveLength(1)
  })
})

test("a provider start cannot move a running OIDC request to another organization", async () => {
  await withHostedLogin("hosted-contradiction.example.com", async (fixture) => {
    const otherId = fixture.organizationSeed("Other")
    const interaction = await fixture.interactionOpen()
    const page = await fixture.loginPageAdapterOpen(interaction)
    expect((await page.providerStart(fixture.providerId)).success).toBe(true)

    const contradicting = await fixture.api.providerStart(fixture.realmId, fixture.providerId, {
      interaction,
      organizationId: otherId,
    })
    expect(contradicting.success).toBe(false)
    expect((await fixture.providerReturn()).status).toBe(302)
    expect(fixture.memberships()).toHaveLength(1)
    expect(fixture.memberships(otherId)).toHaveLength(0)
  })
})

type ExchangeChange = (fixture: HostedLogin, interaction: string) => void

function resultExpect(result: { readonly success: boolean }) {
  expect(result.success).toBe(true)
}

const exchangeChanges: readonly (readonly [string, ExchangeChange])[] = [
  [
    "the provider is disabled",
    ({ database, providerId, realmId }) =>
      resultExpect(externalIdentityProviderDisable({ context, database, providerId, realmId })),
  ],
  [
    "account creation is disabled",
    ({ database, providerId, realmId }) =>
      resultExpect(
        externalIdentityProviderUpdate({
          context,
          database,
          encryptionSecret: systemSecret,
          input: { allowAccountCreation: false },
          providerId,
          realmId,
        }),
      ),
  ],
  [
    "the provider is removed from the login policy",
    ({ database, organizationId, realmId }) =>
      resultExpect(
        organizationLoginPolicySet({ context, database, input: { providerIds: [] }, organizationId, realmId }),
      ),
  ],
  [
    "the organization is deactivated",
    ({ database, organizationId, realmId }) =>
      resultExpect(
        organizationLifecycleSet({ context, database, input: { status: "inactive" }, organizationId, realmId }),
      ),
  ],
  [
    "the OIDC request expires",
    // Only the request: the provider transaction has the same lifetime and stays pending here.
    ({ database }) => database.sqlite.run("UPDATE oidc_interactions SET expires_at = ?", [database.runtime.now()]),
  ],
  [
    "the OIDC request is completed",
    ({ database, realmId }, interaction) => {
      const repository = oidcRepositoryCreate(database.db)
      const found = repository.interactionGetByHandleHash(realmId, oidcHashCreate(interaction))
      if (!found.success || found.data === null) throw new Error("The interaction was not found.")
      resultExpect(repository.interactionComplete(realmId, found.data.id, database.runtime.now()))
    },
  ],
]

const signInTables = ["users", "external_identities", "organization_memberships", "sessions"] as const

/** Starts a provider sign-in for a new OIDC request and returns from the provider after the change. */
async function providerSignInInterrupted(fixture: HostedLogin, change?: ExchangeChange) {
  exchangeInterrupt = undefined
  fixture.browserReset()
  const interaction = await fixture.interactionOpen()
  const page = await fixture.loginPageAdapterOpen(interaction)
  expect((await page.providerStart(fixture.providerId)).success).toBe(true)
  exchangeInterrupt = change === undefined ? undefined : () => change(fixture, interaction)
  return fixture.providerReturn()
}

test("an unchanged provider sign-in during an OIDC request ends with an authorization code", async () => {
  await withHostedLogin("hosted-unchanged.example.com", async (fixture) => {
    const resumed = await fixture.interactionResume(await providerSignInInterrupted(fixture, () => {}))
    expect(resumed.searchParams.get("code")).toBeTruthy()
    expect(fixture.memberships()).toHaveLength(1)
  })
})

for (const [name, change] of exchangeChanges) {
  test(`a new account is refused when ${name} during the provider exchange`, async () => {
    await withHostedLogin("hosted-refused.example.com", async (fixture) => {
      let eventsAfterChange = 0
      const returned = await providerSignInInterrupted(fixture, (current, interaction) => {
        change(current, interaction)
        eventsAfterChange = current.count("events")
      })
      expect(returned.status).toBe(302)
      expect(returned.headers.get("location")).toStartWith("/login?")
      for (const table of signInTables) expect([table, fixture.count(table)]).toEqual([table, 0])
      // Only the failure record written outside the rolled-back sign-in remains.
      expect(fixture.count("events")).toBe(eventsAfterChange + 1)
    })
  })
}

for (const [name, change] of exchangeChanges.filter(([name]) => name !== "account creation is disabled")) {
  test(`an existing account gets no session when ${name} during the provider exchange`, async () => {
    await withHostedLogin("hosted-existing.example.com", async (fixture) => {
      const first = await fixture.interactionResume(await providerSignInInterrupted(fixture))
      expect(first.searchParams.get("code")).toBeTruthy()
      const sessions = fixture.count("sessions")

      const returned = await providerSignInInterrupted(fixture, change)
      expect(returned.headers.get("location")).toStartWith("/login?")
      expect(fixture.count("sessions")).toBe(sessions)
      expect(fixture.memberships()).toHaveLength(1)
    })
  })
}

test("an existing account can still sign in after account creation is disabled during the exchange", async () => {
  await withHostedLogin("hosted-existing-allowed.example.com", async (fixture) => {
    await fixture.interactionResume(await providerSignInInterrupted(fixture))
    const change = exchangeChanges.find(([name]) => name === "account creation is disabled")?.[1]
    const resumed = await fixture.interactionResume(await providerSignInInterrupted(fixture, change))
    expect(resumed.searchParams.get("code")).toBeTruthy()
  })
})

test("parallel provider returns for one sign-in create one account, membership and session", async () => {
  await withHostedLogin("hosted-parallel.example.com", async (fixture) => {
    const interaction = await fixture.interactionOpen()
    const page = await fixture.loginPageAdapterOpen(interaction)
    expect((await page.providerStart(fixture.providerId)).success).toBe(true)

    const returned = await Promise.all([fixture.providerReturn(), fixture.providerReturn()])
    const locations = returned.map((response) => response.headers.get("location") ?? "")
    expect(locations.filter((location) => location.startsWith("/login?"))).toHaveLength(1)
    for (const table of signInTables) expect([table, fixture.count(table)]).toEqual([table, 1])
  })
})

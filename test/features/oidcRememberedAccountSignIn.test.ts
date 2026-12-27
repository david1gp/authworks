import { afterEach, beforeAll, describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Window } from "happy-dom"
import { flush } from "solid-js"
import { serverApplicationCreate } from "../../src/compositions/serverApplicationCreate.js"
import { loginPathResolve } from "../../src/features/login/model/loginPathResolve.js"
import type { LoginScreen } from "../../src/features/login/model/loginScreenSchema.js"
import type { LoginDiscovery } from "../../src/features/login/ui/loginAdapter.js"
import { loginApiCreate } from "../../src/features/login/ui/loginApiCreate.js"
import { loginProductionAdapterCreate } from "../../src/features/login/ui/loginProductionAdapterCreate.js"
import { organizationCreate } from "../../src/features/organizations/actions/organizationCreate.js"
import { organizationDomainRealmSeed } from "../../src/features/organizations/actions/organizationDomainRealmSeed.js"
import { mfaTotpEnrollmentConfirm } from "../../src/features/mfa/actions/mfaTotpEnrollmentConfirm.js"
import { mfaTotpEnrollmentStart } from "../../src/features/mfa/actions/mfaTotpEnrollmentStart.js"
import { mfaTotpCodeCreate } from "../../src/features/mfa/domain/mfaTotpCodeCreate.js"
import { oidcClientCreate } from "../../src/features/oidc/actions/oidcClientCreate.js"
import { oidcSigningKeyCreate } from "../../src/features/oidc/actions/oidcSigningKeyCreate.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const domain = "remembered.example.com"
const origin = `https://${domain}`
const redirectUri = "https://client.example/callback"
const systemSecret = "remembered-account-secret"
const email = "remembered@example.com"
const password = "Correct Horse 12"
const verifier = "verifier-abcdefghijklmnopqrstuvwxyz-0123456789._~"

let createRoot: typeof import("solid-js").createRoot
let createSignal: typeof import("solid-js").createSignal
let loginPageStateCreate: (typeof import("../../src/features/login/ui/loginPageStateCreate.js"))["loginPageStateCreate"]

beforeAll(async () => {
  const solid = await import("solid-js")
  createRoot = solid.createRoot
  createSignal = solid.createSignal
  loginPageStateCreate = (await import("../../src/features/login/ui/loginPageStateCreate.js")).loginPageStateCreate
})

const cleanups: Array<() => unknown> = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

const settle = async () => {
  for (let round = 0; round < 3; round += 1) {
    flush()
    await new Promise<void>((resolve) => setTimeout(resolve, 20))
  }
  flush()
}

async function setupCreate() {
  const directory = await mkdtemp(join(tmpdir(), "authworks-remembered-"))
  cleanups.push(() => rm(directory, { force: true, recursive: true }))
  const testkit = platformTestkitCreate()
  const databasePath = join(directory, "authworks.sqlite")
  const opened = storageDatabaseOpen(databasePath, testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  const database = opened.data
  cleanups.push(() => database.close())
  const realm = realmCreate({ context: realmSystemContextCreate(), database, input: { domain, name: "Remembered" } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const organization = organizationCreate({
    context: realmSystemContextCreate(),
    database,
    input: { name: "Remembered" },
    realmId,
  })
  if (!organization.success) throw new Error(organization.errorMessage)
  const seeded = organizationDomainRealmSeed({
    context: realmSystemContextCreate(),
    database,
    domain,
    organizationId: organization.data.organization.id,
    realmId,
  })
  if (!seeded.success) throw new Error(seeded.errorMessage)
  const context = realmTenantContextCreate(realmId, "anonymous")
  let verificationToken = ""
  const registered = passwordRegister({
    context,
    database,
    input: {
      email,
      organizationId: organization.data.organization.id,
      password,
      profile: {},
      userName: "remembered-user",
    },
    onVerificationToken: (delivery) => {
      verificationToken = delivery.token
    },
    realmId,
  })
  if (!registered.success) throw new Error(registered.errorMessage)
  const verified = passwordEmailVerify({ context, database, input: { token: verificationToken }, realmId })
  if (!verified.success) throw new Error(verified.errorMessage)
  const client = oidcClientCreate({
    context: realmSystemContextCreate(),
    database,
    input: { clientType: "confidential", name: "Client", redirectUris: [redirectUri], trusted: true },
    realmId,
  })
  if (!client.success) throw new Error(client.errorMessage)
  const key = oidcSigningKeyCreate({
    context: realmSystemContextCreate(),
    database,
    encryptionSecret: systemSecret,
    realmId,
  })
  if (!key.success) throw new Error(key.errorMessage)
  const app = serverApplicationCreate({
    browserMode: true,
    databasePath,
    publicOrigin: origin,
    runtime: testkit.runtime,
    systemSecret,
  })
  if (!app.success) throw new Error(app.errorMessage)
  cleanups.push(() => app.data.stop())

  /** A browser: one cookie jar for page requests and the login page's own API calls. */
  const cookies = new Map<string, string>()
  const requests: string[] = []
  const browserFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input instanceof Request ? input : new URL(input, origin), init)
    requests.push(new URL(request.url).pathname)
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
  const previousFetch = globalThis.fetch
  globalThis.fetch = browserFetch as typeof fetch
  const globals = globalThis as unknown as Record<string, unknown>
  const previousWindow = globals.window
  const previousDocument = globals.document
  const browserWindow = new Window()
  globals.window = browserWindow
  globals.document = browserWindow.document
  cleanups.push(() => {
    globalThis.fetch = previousFetch
    globals.window = previousWindow
    globals.document = previousDocument
  })

  const authorize = (extra: Record<string, string>) =>
    browserFetch(
      `${origin}/oauth2/authorize?${new URLSearchParams({
        client_id: client.data.client.id,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid",
        state: "remembered-state",
        ...extra,
      })}`,
      { headers: { accept: "text/html" }, redirect: "manual" },
    )

  /** Opens the hosted login as production wires it; `resumed` is the response the application's browser gets. */
  const loginPageOpen = async (handle: string | undefined, server?: "sign-in-route-missing") => {
    const loginFetch: typeof browserFetch = async (input, init) => {
      const response = await browserFetch(input, init)
      const missing = server !== undefined && String(input).includes("/oauth2/interaction/sign-in")
      return missing ? new Response("Not Found", { status: 404 }) : response
    }
    const [screen, screenSet] = createSignal<LoginScreen>("chooser")
    let discovery: LoginDiscovery | undefined
    let resumed: Promise<Response> | undefined
    let dispose = () => {}
    const state = createRoot((rootDispose) => {
      dispose = rootDispose
      return loginPageStateCreate({
        adapter: loginProductionAdapterCreate({
          api: loginApiCreate({ baseUrl: origin, fetch: loginFetch }),
          discovery: () => discovery,
          discoverySet: (found) => {
            discovery = found
          },
          domain,
          interactionHandle: () => handle,
          interactionResume: () => {
            resumed =
              handle === undefined
                ? Promise.resolve(new Response())
                : browserFetch(`${origin}/oauth2/authorize?interaction=${handle}`, {
                    headers: { accept: "text/html" },
                    redirect: "manual",
                  })
          },
        }),
        basePath: "/login",
        mfaChallengeRequired: () => true,
        navigate: (path) => screenSet(loginPathResolve(path, "/login")?.screen ?? "unsupported"),
        screen,
      })
    })
    cleanups.push(() => dispose())
    await settle()
    return { resumed: () => resumed, state }
  }

  const submit = { preventDefault: () => {} } as SubmitEvent
  const passwordSignIn = async (page: Awaited<ReturnType<typeof loginPageOpen>>) => {
    testkit.advance(1_000)
    page.state.password.set(password)
    flush()
    await page.state.passwordSubmit(submit)
    await settle()
  }

  /** Signs in through the normal password method, as the chooser offers it. */
  const otherMethodSignIn = async (page: Awaited<ReturnType<typeof loginPageOpen>>) => {
    page.state.go("password")
    await settle()
    page.state.identifier.set("remembered-user")
    flush()
    await passwordSignIn(page)
  }

  let totpSecret = ""
  const totpCode = () => {
    const code = mfaTotpCodeCreate(totpSecret, Math.floor(testkit.runtime.now() / 30_000))
    if (!code.success) throw new Error(code.errorMessage)
    return code.data
  }
  const totpEnroll = () => {
    const userId = verified.data.user.id
    const enrolled = mfaTotpEnrollmentStart({ database, encryptionSecret: systemSecret, realmId, userId })
    if (!enrolled.success) throw new Error(enrolled.errorMessage)
    totpSecret = enrolled.data.secret
    const confirmed = mfaTotpEnrollmentConfirm({
      database,
      encryptionSecret: systemSecret,
      input: { code: totpCode(), enrollmentId: enrolled.data.enrollment.id },
      realmId,
      userId,
    })
    if (!confirmed.success) throw new Error(confirmed.errorMessage)
    testkit.advance(60_000)
  }

  return {
    authorize,
    browserFetch,
    loginPageOpen,
    otherMethodSignIn,
    passwordSignIn,
    requests,
    submit,
    testkit,
    totpCode,
    totpEnroll,
  }
}

function handleRead(response: Response): string {
  expect(response.status).toBe(302)
  const location = response.headers.get("location") ?? ""
  expect(location).toStartWith("/login?")
  return new URL(location, origin).searchParams.get("interaction") ?? ""
}

async function signedInBrowserCreate(prepared?: Awaited<ReturnType<typeof setupCreate>>) {
  const setup = prepared ?? (await setupCreate())
  const page = await setup.loginPageOpen(undefined)
  page.state.identifier.set(email)
  flush()
  await setup.passwordSignIn(page)
  setup.testkit.advance(60_000)
  return setup
}

describe("a remembered account while the application asks for a fresh sign-in", () => {
  const freshRequests: readonly (readonly [string, Record<string, string>])[] = [
    ["prompt=login", { prompt: "login" }],
    ["prompt=select_account", { prompt: "select_account" }],
    ["an outlived max_age", { max_age: "30" }],
  ]
  for (const [name, params] of freshRequests) {
    test(`${name}: no remembered account is offered, signing in again gives the application its code`, async () => {
      const setup = await signedInBrowserCreate()
      const page = await setup.loginPageOpen(handleRead(await setup.authorize(params)))
      expect(page.state.recentAccounts()).toEqual([])

      await setup.otherMethodSignIn(page)

      const callback = new URL((await page.resumed())?.headers.get("location") ?? "")
      expect(callback.origin + callback.pathname).toBe(redirectUri)
      expect(callback.searchParams.get("code")).toBeString()
      expect(setup.requests.some((path) => path.endsWith("/sessions/recent/resume"))).toBe(false)
    })
  }

  const secondFactorRequests: readonly (readonly [string, Record<string, string>])[] = [
    ["prompt=login", { prompt: "login" }],
    ["acr_values=multi_factor", { acr_values: "multi_factor" }],
    ["multi_factor in a long acr_values list", { acr_values: `urn:example:${"x".repeat(300)} multi_factor` }],
  ]
  for (const [name, params] of secondFactorRequests) {
    test(`${name} with a second factor: password, code, then the application receives its code`, async () => {
      const setup = await signedInBrowserCreate()
      // The remembered session stays single-factor: the factor is added after it signed in.
      setup.totpEnroll()
      const handle = handleRead(await setup.authorize(params))
      const page = await setup.loginPageOpen(handle)
      expect(page.state.recentAccounts()).toEqual([])

      await setup.otherMethodSignIn(page)
      if (page.state.screen() === "mfa") page.state.go("mfa-totp")
      await settle()
      expect(page.state.screen()).toBe("mfa-totp")
      expect(page.resumed()).toBeUndefined()
      page.state.mfaCodeSet(setup.totpCode())
      flush()
      await page.state.mfaSubmit(setup.submit)
      await settle()

      expect((await page.resumed())?.headers.get("location")).toStartWith(`${redirectUri}?code=`)
    })
  }
})

test("without a request for a fresh sign-in a remembered account resumes as before", async () => {
  const setup = await signedInBrowserCreate()
  const page = await setup.loginPageOpen(undefined)

  await page.state.recentAccountSelect(page.state.recentAccounts()[0])
  await settle()

  expect(page.resumed()).toBeDefined()
  expect(setup.requests.some((path) => path.endsWith("/sessions/recent/resume"))).toBe(true)
})

test("the interaction answer is unchanged and a separate route tells the login page about a fresh sign-in", async () => {
  const setup = await signedInBrowserCreate()
  const handle = handleRead(await setup.authorize({ prompt: "login" }))

  const details = await setup.browserFetch(`${origin}/oauth2/interaction?interaction=${handle}`)
  expect(Object.keys(await details.json()).sort()).toEqual([
    "client_id",
    "client_name",
    "realm_id",
    "redirect_uri",
    "scopes",
  ])
  const signIn = await setup.browserFetch(`${origin}/oauth2/interaction/sign-in?interaction=${handle}`)
  expect(await signIn.json()).toEqual({ sign_in_required: true })
  // A browser that did not start the request (no interaction cookie) gets no answer.
  const foreign = await setup.browserFetch(`${origin}/oauth2/interaction/sign-in?interaction=${"a".repeat(43)}`)
  expect(foreign.ok).toBe(false)
})

/** A request that started signed out, with the browser signed in since (another tab): any sign-in completes it. */
async function signedInDuringRequestCreate() {
  const setup = await setupCreate()
  const handle = handleRead(await setup.authorize({}))
  await signedInBrowserCreate(setup)
  return { handle, setup }
}

test("without a required fresh sign-in the remembered account stays offered", async () => {
  const { handle, setup } = await signedInDuringRequestCreate()
  const page = await setup.loginPageOpen(handle)

  expect(page.state.recentAccounts().map((account) => account.identifier)).toEqual(["remembered-user"])
})

test("a server without the sign-in route (rollback) offers no remembered account", async () => {
  const { handle, setup } = await signedInDuringRequestCreate()
  const page = await setup.loginPageOpen(handle, "sign-in-route-missing")

  expect(setup.requests).toContain("/oauth2/interaction/sign-in")
  expect(page.state.recentAccounts()).toEqual([])
})

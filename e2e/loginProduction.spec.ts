import type { Page, Route } from "@playwright/test"
import { expect } from "@playwright/test"
import { sessionBrowserModeHeaderName } from "../src/features/sessions/public/sessionBrowserModeHeaderName.js"
import { anonymousLoginContextRouteFulfill } from "./fixtures/anonymousLoginContextRouteFulfill.js"
import { loginCsrfFixture } from "./fixtures/loginCsrfFixture.js"
import { loginDiscoveryFixture } from "./fixtures/loginDiscoveryFixture.js"
import { loginRecentSessionsFixture } from "./fixtures/loginRecentSessionsFixture.js"
import { e2eBrowserConsoleTest as test } from "./harness/e2eBrowserConsoleTest.js"

const realmId = "018f0000-0000-7000-8000-000000000001"
const organizationId = "018f0000-0000-7000-8000-000000000002"
const providerId = "018f0000-0000-7000-8000-000000000003"
const logoUrl = "https://assets.example.com/northwind-logo.svg"

const discovery = loginDiscoveryFixture.body

const authentication = { authenticatedAt: 1, realmId, userId: "user-1" }
const rememberedSession = {
  assurance: "authenticated",
  authenticationMethod: "password",
  createdAt: 1,
  current: true,
  device: {},
  expiresAt: 2,
  id: "session-1",
  lastUsedAt: 1,
  loginIdentifier: "alex@northwind.example",
  realmId,
  revokedAt: null,
  subjectId: "user-1",
  subjectType: "user",
  userId: "user-1",
}
const whatsappDiscovery = {
  ...discovery,
  policy: { ...discovery.policy, allowWhatsappOtp: true },
}

const errorResponse = (status: number, code: string) => ({
  json: { error: { code, message: "The request failed.", op: "loginMock", status } },
  status,
})

type LoginRouteHandler = (route: Route, pathname: string) => Promise<unknown> | unknown

async function loginBackendMock(page: Page, handler: LoginRouteHandler, discovered = discovery) {
  const requests: { body: string; headers: Record<string, string>; pathname: string }[] = []
  await page.route(/^https?:\/\/[^/]+\/(?:realms\/|organization-discovery|oauth2\/)/, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    requests.push({ body: route.request().postData() ?? "", headers: route.request().headers(), pathname })
    if (pathname === "/organization-discovery") return route.fulfill({ json: discovered })
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: loginCsrfFixture.body })
    if (pathname.endsWith("/sessions/recent")) return route.fulfill({ json: loginRecentSessionsFixture.body })
    const anonymous = anonymousLoginContextRouteFulfill(route, pathname)
    if (anonymous !== undefined) return anonymous
    // The second-factor list comes from the server. No current factor is reported, so picking one selects it.
    if (pathname.endsWith("/mfa/challenge/read")) {
      const body = JSON.parse(route.request().postData() ?? "{}") as { token?: string }
      return route.fulfill({
        json: {
          challenge: {
            availableFactors: [...new Set([...discovered.policy.preferredFactorOrder, "recovery_code"])],
            expiresAt: 600_000,
            id: "mfa-challenge",
            purpose: "login",
            requiredAssurance: "multi_factor",
          },
          token: body.token,
        },
      })
    }
    // The server fixes a challenge's factor at creation; the login UI selects the user-picked one first.
    if (pathname.endsWith("/mfa/challenge/factor")) {
      const body = JSON.parse(route.request().postData() ?? "{}") as { factor?: string; token?: string }
      return route.fulfill({
        json: {
          challenge: {
            expiresAt: 600_000,
            factor: body.factor,
            id: "mfa-challenge",
            purpose: "login",
            requiredAssurance: "multi_factor",
          },
          token: body.token,
        },
      })
    }
    return handler(route, pathname)
  })
  return requests
}

function factorSelections(requests: readonly { body: string; pathname: string }[]) {
  return requests
    .filter((request) => request.pathname.endsWith("/mfa/challenge/factor"))
    .map((request) => JSON.parse(request.body) as { factor: string; token: string })
}

for (const [name, signInRoute] of [
  ["the application asks for a new sign-in", { json: { sign_in_required: true } }],
  ["the server has no answer about a new sign-in", errorResponse(404, "platform.not-found")],
] as const)
  test(`no remembered account is offered when ${name}`, async ({ page }) => {
    const requests = await loginBackendMock(page, (route, pathname) =>
      pathname === "/oauth2/interaction/sign-in"
        ? route.fulfill(signInRoute)
        : route.fulfill({ json: { authentication } }),
    )
    // Registered after the general mock, so it takes precedence for the remembered accounts.
    await page.route(/\/sessions\/recent$/, (route) => route.fulfill({ json: { items: [rememberedSession] } }))
    const answered = page.waitForResponse(/\/oauth2\/interaction\/sign-in/)
    await page.goto(`/login?interaction=${"a".repeat(43)}`)
    await answered

    await expect(page.getByRole("button", { name: /Password/ })).toBeVisible()
    await expect(page.getByRole("button", { name: "alex@northwind.example" })).toHaveCount(0)
    expect(requests.map((request) => request.pathname)).toContain("/oauth2/interaction/sign-in")
  })

for (const [name, back] of [
  ["the back button of the form", (page: Page) => page.getByRole("button", { name: "Back" }).click()],
  ["browser back", (page: Page) => page.goBack()],
] as const)
  test(`a typed password is gone after leaving with ${name} and choosing another account`, async ({ page }) => {
    await loginBackendMock(page, (route, pathname) =>
      pathname.endsWith("/recent/resume")
        ? route.fulfill(errorResponse(401, "sessions.unauthorized"))
        : route.fulfill({ json: { authentication } }),
    )
    await page.route(/\/sessions\/recent$/, (route) => route.fulfill({ json: { items: [rememberedSession] } }))
    await page.goto("/login")
    await page.getByRole("button", { name: /Password/ }).click()
    await page.locator('input[autocomplete="username"]').fill("sam@northwind.example")
    await page.locator('input[autocomplete="current-password"]').fill("first password")

    await back(page)
    await page.getByRole("button", { name: "alex@northwind.example" }).click()

    await expect(page.locator('input[autocomplete="current-password"]')).toHaveValue("")
  })

test("production sign-in discovers the realm at runtime and never hardcodes an identifier", async ({ page }) => {
  const requests = await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))

  await page.goto("/login")

  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  expect(requests[0]?.pathname).toBe("/organization-discovery")
})

test("production chooser splits own methods and every external provider into two columns on wide screens", async ({
  page,
}) => {
  const secondProviderId = "018f0000-0000-7000-8000-000000000004"
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }), {
    ...discovery,
    policy: { ...discovery.policy, providerIds: [providerId, secondProviderId] },
    providers: [
      { displayName: "Google", id: secondProviderId, type: "google" },
      { displayName: "GitHub", id: providerId, type: "github" },
    ],
  })

  await page.goto("/login")

  const heading = page.getByRole("heading", { name: "Choose a method" })
  await expect(heading).toBeFocused()
  // Programmatic focus moves screen-reader context; it must not paint a box around the heading.
  expect(await heading.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("none")
  const lists = page.locator(".login-chooser-list")
  await expect(lists).toHaveCount(2)
  await expect(lists.nth(0).getByRole("listitem")).toHaveCount(3)
  await expect(lists.nth(1).getByRole("listitem")).toHaveCount(2)
  await expect(lists.nth(1)).toContainText("Continue with Google")
  await expect(lists.nth(1)).toContainText("Continue with GitHub")

  const headingBox = await heading.boundingBox()
  const ownBox = await lists.nth(0).boundingBox()
  const providerBox = await lists.nth(1).boundingBox()
  expect(headingBox && ownBox && providerBox).toBeTruthy()
  if (!headingBox || !ownBox || !providerBox) return
  expect(ownBox.y - (headingBox.y + headingBox.height)).toBeGreaterThanOrEqual(16)
  // Wide screens: providers form a second column aligned with the first.
  expect(providerBox.x).toBeGreaterThan(ownBox.x + ownBox.width)
  expect(Math.abs(providerBox.y - ownBox.y)).toBeLessThanOrEqual(1)

  // Narrow screens: the same groups stack, providers below the own methods.
  await page.setViewportSize({ height: 844, width: 390 })
  const narrowOwnBox = await lists.nth(0).boundingBox()
  const narrowProviderBox = await lists.nth(1).boundingBox()
  if (!narrowOwnBox || !narrowProviderBox) throw new Error("chooser lists are not rendered")
  expect(narrowProviderBox.y).toBeGreaterThan(narrowOwnBox.y + narrowOwnBox.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(
    true,
  )

  for (const list of await lists.all()) {
    const boxes = await Promise.all((await list.getByRole("listitem").all()).map((item) => item.boundingBox()))
    for (let index = 1; index < boxes.length; index += 1) {
      const previous = boxes[index - 1]
      expect((boxes[index]?.y ?? 0) - ((previous?.y ?? 0) + (previous?.height ?? 0))).toBeGreaterThanOrEqual(8)
    }
  }
})

test("production chooser renders the Apple provider with the Sign in with Apple button", async ({ page }) => {
  const appleProviderId = "018f0000-0000-7000-8000-000000000005"
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }), {
    ...discovery,
    policy: { ...discovery.policy, providerIds: [providerId, appleProviderId] },
    providers: [
      { displayName: "GitHub", id: providerId, type: "github" },
      { displayName: "Apple", id: appleProviderId, type: "apple" },
    ],
  })

  await page.goto("/login")

  const lists = page.locator(".login-chooser-list")
  await expect(lists.nth(1).getByRole("listitem")).toHaveCount(2)
  await expect(lists.nth(1)).toContainText("Sign in with Apple")
  await expect(lists.nth(1)).toContainText("Continue with GitHub")
})

test("production chooser stays a single column without external providers", async ({ page }) => {
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }), {
    ...discovery,
    policy: { ...discovery.policy, allowExternalIdentity: false, providerIds: [] },
    providers: [],
  })

  await page.goto("/login")

  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  await expect(page.locator(".login-chooser")).toHaveAttribute("data-layout", "single")
  await expect(page.locator(".login-chooser-list")).toHaveCount(1)
  const frameWidth = await page.locator("main.login-frame").evaluate((frame) => frame.getBoundingClientRect().width)
  expect(frameWidth).toBeLessThanOrEqual(470)
})

test("production chooser shows WhatsApp only when policy and availability allow it", async ({ page }) => {
  const requests = await loginBackendMock(
    page,
    (route, pathname) =>
      pathname.endsWith("/whatsapp-otp/availability")
        ? route.fulfill({ json: { available: true } })
        : route.fulfill({ json: { authentication } }),
    whatsappDiscovery,
  )

  await page.goto("/login")

  await expect(page.getByRole("button", { name: /WhatsApp code/ })).toBeVisible()
  await expect(page.getByText("Receive a one-time code on WhatsApp")).toBeVisible()
  expect(requests.map((request) => request.pathname)).toContain(`/realms/${realmId}/whatsapp-otp/availability`)
})

test("production chooser omits WhatsApp when production availability is unhealthy", async ({ page }) => {
  await loginBackendMock(
    page,
    (route, pathname) =>
      pathname.endsWith("/whatsapp-otp/availability")
        ? route.fulfill({ json: { available: false } })
        : route.fulfill({ json: { authentication } }),
    whatsappDiscovery,
  )

  await page.goto("/login")

  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  await expect(page.getByRole("button", { name: /WhatsApp code/ })).toHaveCount(0)
})

test("production direct WhatsApp routes return to the chooser when policy disables WhatsApp", async ({ page }) => {
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))

  for (const path of ["/login/whatsapp-otp", "/login/whatsapp-otp/code"]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login\/chooser$/)
    await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  }
})

test("production browser-history WhatsApp entries refresh availability for outage and recovery", async ({ page }) => {
  let availabilityCalls = 0
  await loginBackendMock(
    page,
    (route, pathname) => {
      if (pathname.endsWith("/whatsapp-otp/availability")) {
        availabilityCalls += 1
        return route.fulfill({ json: { available: availabilityCalls !== 2 } })
      }
      return route.fulfill({ json: { authentication } })
    },
    whatsappDiscovery,
  )

  await page.goto("/login/chooser")
  await expect(page.getByRole("button", { name: /WhatsApp code/ })).toBeVisible()
  await page.getByRole("button", { name: /WhatsApp code/ }).click()
  await expect(page).toHaveURL(/\/login\/whatsapp-otp$/)

  await page.goBack()
  await expect(page).toHaveURL(/\/login\/chooser$/)
  await page.goForward()
  await expect(page).toHaveURL(/\/login\/chooser$/)
  expect(availabilityCalls).toBe(2)

  await page.goBack()
  await expect(page).toHaveURL(/\/login\/whatsapp-otp$/)
  await expect.poll(() => availabilityCalls).toBe(3)
  await expect(page.getByRole("heading", { name: "Sign in with WhatsApp" })).toBeVisible()
})

test("a production WhatsApp sign-in starts, resends, verifies, and continues authenticated", async ({ page }) => {
  const requests = await loginBackendMock(
    page,
    (route, pathname) => {
      if (pathname.endsWith("/whatsapp-otp/availability")) return route.fulfill({ json: { available: true } })
      if (pathname.endsWith("/whatsapp-otp/start"))
        return route.fulfill({
          json: { accepted: true, challengeId: "wa-challenge-1", expiresAt: 600_000, retryAt: 0 },
        })
      if (pathname.endsWith("/whatsapp-otp/resend"))
        return route.fulfill({
          json: { accepted: true, challengeId: "wa-challenge-2", expiresAt: 600_000, retryAt: 0 },
        })
      if (pathname.endsWith("/whatsapp-otp/verify"))
        return route.fulfill({
          headers: { "set-cookie": "session=e2e-session; Path=/; HttpOnly; Secure; SameSite=Lax" },
          json: { authentication },
        })
      return route.fulfill({ json: { authentication } })
    },
    whatsappDiscovery,
  )

  await page.goto("/login/whatsapp-otp")
  await expect(page.getByRole("heading", { name: "Sign in with WhatsApp" })).toBeVisible()
  await page.getByLabel("WhatsApp phone number").fill("+15551234567")
  await page.getByRole("button", { name: "Send WhatsApp code", exact: true }).click()

  await expect(page.getByRole("heading", { name: "WhatsApp verification code" })).toBeVisible()
  await expect(page.getByText("Enter the code sent to +15551234567 on WhatsApp.", { exact: true })).toBeVisible()
  const start = requests.find((request) => request.pathname.endsWith("/whatsapp-otp/start"))
  expect(JSON.parse(start?.body ?? "{}")).toMatchObject({ organizationId, phoneNumber: "+15551234567" })

  await page.getByRole("button", { name: "Resend code", exact: true }).click()
  await expect
    .poll(() => requests.filter((request) => request.pathname.endsWith("/whatsapp-otp/resend")).length)
    .toBe(1)

  await page.locator("#whatsapp-otp-code").fill("123456")
  await page.getByRole("button", { name: "Continue", exact: true }).click()

  await expect(page).toHaveURL(/\/account$/)
  const verify = requests.find((request) => request.pathname.endsWith("/whatsapp-otp/verify"))
  expect(JSON.parse(verify?.body ?? "{}")).toMatchObject({
    challengeId: "wa-challenge-2",
    code: "123456",
    organizationId,
  })
  for (const path of ["/whatsapp-otp/start", "/whatsapp-otp/resend", "/whatsapp-otp/verify"]) {
    const request = requests.find((candidate) => candidate.pathname.endsWith(path))
    expect(request?.headers[sessionBrowserModeHeaderName]).toBe("true")
    expect(request?.headers.authorization).toBeUndefined()
  }
  const sessionCookie = (await page.context().cookies()).find((cookie) => cookie.name === "session")
  expect(sessionCookie?.value).toBe("e2e-session")
  expect(sessionCookie?.httpOnly).toBe(true)
  expect(await page.evaluate(() => document.cookie)).not.toContain("session=")
})

test("production WhatsApp errors remain inline during phone start and code verification", async ({ page }) => {
  let startAttempts = 0
  await loginBackendMock(
    page,
    (route, pathname) => {
      if (pathname.endsWith("/whatsapp-otp/availability")) return route.fulfill({ json: { available: true } })
      if (pathname.endsWith("/whatsapp-otp/start")) {
        startAttempts += 1
        return startAttempts === 1
          ? route.fulfill({
              json: {
                error: {
                  code: "whatsapp-otp.invalid",
                  message: "The WhatsApp code could not be sent.",
                  op: "whatsappOtpStart",
                  status: 422,
                },
              },
              status: 422,
            })
          : route.fulfill({ json: { accepted: true, challengeId: "wa-challenge", expiresAt: 600_000, retryAt: 0 } })
      }
      if (pathname.endsWith("/whatsapp-otp/verify"))
        return route.fulfill({
          json: {
            error: {
              code: "whatsapp-otp.invalid",
              message: "The WhatsApp code is incorrect.",
              op: "whatsappOtpVerify",
              status: 401,
            },
          },
          status: 401,
        })
      return route.fulfill({ json: { authentication } })
    },
    whatsappDiscovery,
  )

  await page.goto("/login/whatsapp-otp")
  await page.getByLabel("WhatsApp phone number").fill("+15551234567")
  await page.getByRole("button", { name: "Send WhatsApp code", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("The WhatsApp code could not be sent.")
  await expect(page.getByRole("heading", { name: "Sign in with WhatsApp" })).toBeVisible()

  await page.getByRole("button", { name: "Send WhatsApp code", exact: true }).click()
  await page.locator("#whatsapp-otp-code").fill("000000")
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("The WhatsApp code is incorrect.")
  await expect(page.getByRole("heading", { name: "WhatsApp verification code" })).toBeVisible()
})

test("a production WhatsApp authentication can continue through MFA", async ({ page }) => {
  const requests = await loginBackendMock(
    page,
    (route, pathname) => {
      if (pathname.endsWith("/whatsapp-otp/availability")) return route.fulfill({ json: { available: true } })
      if (pathname.endsWith("/whatsapp-otp/start"))
        return route.fulfill({ json: { accepted: true, challengeId: "wa-challenge", expiresAt: 600_000, retryAt: 0 } })
      if (pathname.endsWith("/whatsapp-otp/verify"))
        return route.fulfill({
          json: {
            authentication,
            challenge: {
              challenge: {
                expiresAt: 600_000,
                id: "mfa-challenge",
                purpose: "login",
                requiredAssurance: "multi_factor",
              },
              token: "t".repeat(43),
            },
          },
        })
      if (pathname.endsWith("/mfa/challenge/complete")) return route.fulfill({ json: { authentication } })
      return route.fulfill({ json: { authentication } })
    },
    whatsappDiscovery,
  )

  await page.goto("/login/whatsapp-otp")
  await page.getByLabel("WhatsApp phone number").fill("+15551234567")
  await page.getByRole("button", { name: "Send WhatsApp code", exact: true }).click()
  await page.locator("#whatsapp-otp-code").fill("123456")
  await page.getByRole("button", { name: "Continue", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/mfa$/)
  await page.getByRole("button", { name: "Authenticator app" }).click()
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Verify", exact: true }).click()

  await expect(page).toHaveURL(/\/account$/)
  expect(requests.some((request) => request.pathname.endsWith("/mfa/challenge/complete"))).toBe(true)
})

test("production login renders the discovered branding logo instead of the fallback", async ({ page }) => {
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))
  await page.route(logoUrl, (route) =>
    route.fulfill({ body: '<svg xmlns="http://www.w3.org/2000/svg" />', contentType: "image/svg+xml" }),
  )

  await page.goto("/login")

  await expect(page.locator("img.login-brand-logo")).toHaveAttribute("src", logoUrl)
  await expect(page.locator("svg.login-brand-logo")).toHaveCount(0)
})

test("a successful production password sign-in returns to a validated return path", async ({ page }) => {
  const requests = await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))

  await page.goto("/login/password?return_to=%2Faccount%23profile")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/account#profile$/)
  const login = requests.find((request) => request.pathname.endsWith("/password/login"))
  expect(login?.pathname).toBe(`/realms/${realmId}/password/login`)
  expect(JSON.parse(login?.body ?? "{}")).toMatchObject({ identifier: "alex@acme.example", organizationId })
})

test("an attacker-supplied return path is discarded in favour of the safe default", async ({ page }) => {
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))

  await page.goto("/login/password?return_to=https%3A%2F%2Fevil.example%2Fsteal")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/account$/)
})

test("a production sign-in failure is shown in place without disclosing the account", async ({ page }) => {
  await loginBackendMock(page, (route, pathname) =>
    pathname.endsWith("/password/login")
      ? route.fulfill({
          json: {
            error: {
              code: "passwords.unauthorized",
              message: "The identifier or password is incorrect.",
              op: "passwordLogin",
              status: 401,
            },
          },
          status: 401,
        })
      : route.fulfill({ json: {} }),
  )

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("wrong")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page.getByRole("alert")).toContainText(
    "Those sign-in details didn't work. Check your full email address or username and password, or reset your password.",
  )
  await expect(page).toHaveURL(/\/login\/password$/)
})

test("a second-factor challenge is gone after going back to the password page", async ({ page }) => {
  await loginBackendMock(page, (route) =>
    route.fulfill({
      json: {
        authentication,
        challenge: {
          challenge: { expiresAt: 2, id: "challenge-1", purpose: "login", requiredAssurance: "multi_factor" },
          token: "t".repeat(43),
        },
      },
    }),
  )
  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(/\/login\/mfa$/)

  await page.goBack()
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("")
  await page.goForward()

  await expect(page.getByRole("button", { name: "Start sign-in again" })).toBeVisible()
})

test("a second-factor challenge advances the production sign-in to verification", async ({ page }) => {
  await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/password/login"))
      return route.fulfill({
        json: {
          authentication,
          challenge: {
            challenge: { expiresAt: 2, id: "challenge-1", purpose: "login", requiredAssurance: "multi_factor" },
            token: "t".repeat(43),
          },
        },
      })
    return route.fulfill({ json: { authentication } })
  })

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/mfa$/)
  await page.getByRole("button", { name: "Authenticator app" }).click()
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Verify", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
})

test("an IdP MFA challenge in the login URL seeds verification without another sign-in", async ({ page }) => {
  const challengeToken = "u".repeat(43)
  let completedToken: string | undefined
  const requests = await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/mfa/challenge/complete")) {
      completedToken = (JSON.parse(route.request().postData() ?? "{}") as { token?: string }).token
      return route.fulfill({ json: { authentication } })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto(`/login/mfa?mfa_challenge=${challengeToken}`)

  // The bearer token is seeded into page state and stripped from the URL immediately, so a
  // direct IdP sign-in that yields only a challenge can still complete verification here.
  await expect(page).toHaveURL(/\/login\/mfa$/)
  await page.getByRole("button", { name: "Authenticator app" }).click()
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Verify", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  expect(completedToken).toBe(challengeToken)
  expect(factorSelections(requests)).toEqual([{ factor: "totp", token: challengeToken }])
})

const enrollmentStart = {
  enrollment: {
    confirmedAt: null,
    id: "enrollment-1",
    label: "Authenticator app",
    status: "pending",
    userId: "user-1",
  },
  otpauthUri: "otpauth://totp/acme:user-1?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=acme",
  secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
}

test("required MFA without a factor sets up an authenticator app and signs in with the enrollment challenge", async ({
  page,
}) => {
  const enrollToken = "n".repeat(43)
  const enrollRequests: { body: unknown; pathname: string }[] = []
  await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/password/login"))
      return route.fulfill({
        json: {
          authentication,
          challenge: {
            challenge: {
              availableFactors: ["totp"],
              expiresAt: 600_000,
              factor: "totp",
              id: "challenge-enroll",
              purpose: "enroll",
              requiredAssurance: "multi_factor",
            },
            token: enrollToken,
          },
        },
      })
    if (pathname.endsWith("/mfa/challenge/totp/enroll") || pathname.endsWith("/mfa/challenge/totp/confirm")) {
      enrollRequests.push({ body: JSON.parse(route.request().postData() ?? "{}"), pathname })
      return route.fulfill({ json: pathname.endsWith("/enroll") ? enrollmentStart : { authentication } })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/mfa\/enroll$/)
  await expect(page.getByRole("heading", { name: "Set up 2-step verification" })).toBeVisible()
  // Only the factor the enrollment challenge permits is offered: no passkey, email code, or recovery code.
  await expect(page.getByRole("button", { name: /Set up/ })).toHaveCount(1)
  await page.getByRole("button", { name: "Set up Authenticator app" }).click()
  await page.getByRole("button", { name: "Start authenticator setup", exact: true }).click()
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Finish setup", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)

  expect(enrollRequests.map((request) => request.pathname.split("/mfa/")[1])).toEqual([
    "challenge/totp/enroll",
    "challenge/totp/confirm",
  ])
  expect(enrollRequests[0]?.body).toEqual({ token: enrollToken })
  expect(enrollRequests[1]?.body).toEqual({ code: "123456", enrollmentId: "enrollment-1", token: enrollToken })
})

test("an IdP enrollment challenge in the login URL seeds forced authenticator setup", async ({ page }) => {
  const enrollToken = "q".repeat(43)
  const enrollRequests: unknown[] = []
  await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/mfa/challenge/totp/enroll")) {
      enrollRequests.push(JSON.parse(route.request().postData() ?? "{}"))
      return route.fulfill({ json: enrollmentStart })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto(`/login/mfa/enroll?mfa_challenge=${enrollToken}`)

  await expect(page).toHaveURL(/\/login\/mfa\/enroll$/)
  await expect(page.getByRole("button", { name: /Set up/ })).toHaveCount(1)
  await page.getByRole("button", { name: "Set up Authenticator app" }).click()
  await page.getByRole("button", { name: "Start authenticator setup", exact: true }).click()
  await expect(page.getByLabel("Verification code")).toBeVisible()
  expect(enrollRequests).toEqual([{ token: enrollToken }])
})

test("an IdP MFA challenge can complete with an emailed code instead of another sign-in", async ({ page }) => {
  const challengeToken = "e".repeat(43)
  let startedToken: string | undefined
  let completedBody: { code?: string; token?: string } = {}
  const requests = await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/mfa/challenge/email-otp/start")) {
      startedToken = (JSON.parse(route.request().postData() ?? "{}") as { token?: string }).token
      return route.fulfill({
        json: { accepted: true, challengeId: "mfa-email-1", expiresAt: 2, retryAt: 0 },
      })
    }
    if (pathname.endsWith("/mfa/challenge/complete")) {
      completedBody = JSON.parse(route.request().postData() ?? "{}")
      return route.fulfill({ json: { authentication } })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto(`/login/mfa?mfa_challenge=${challengeToken}`)

  // Email and passkey second factors must be usable here, not grayed out: the server offers
  // email codes to every verified address, so IdP sign-ins depend on this transport.
  await expect(page.getByRole("button", { name: /Email code/ })).toBeEnabled()
  await expect(page.getByRole("button", { name: /Passkey/ })).toBeEnabled()
  await page.getByRole("button", { name: /Email code/ }).click()
  await expect(page).toHaveURL(/\/login\/mfa\/email-otp$/)
  await page.getByRole("button", { name: "Send code" }).click()
  await expect.poll(() => startedToken).toBe(challengeToken)

  await expect(page).toHaveURL(/\/login\/mfa\/email-otp\/code$/)
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Verify", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  expect(completedBody).toMatchObject({ code: "123456", token: challengeToken })
  // Email OTP is selected before its code is sent, and not re-selected for verification.
  expect(factorSelections(requests)).toEqual([{ factor: "email_otp", token: challengeToken }])
})

test("an OIDC interaction resumes at the authorization endpoint with its opaque handle", async ({ page }) => {
  const handle = "a".repeat(43)
  const resumed: string[] = []
  await loginBackendMock(page, (route, pathname) => {
    if (pathname === "/oauth2/authorize") {
      resumed.push(route.request().url())
      return route.fulfill({ body: "resumed", contentType: "text/html" })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto(`/login/password?interaction=${handle}&return_to=%2Foauth2%2Fauthorize%3Finteraction%3D${handle}`)
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect.poll(() => resumed.length).toBeGreaterThan(0)
  expect(resumed[0]).toContain(`interaction=${handle}`)
})

test("a forged interaction handle is not forwarded to the authorization endpoint", async ({ page }) => {
  const resumed: string[] = []
  await loginBackendMock(page, (route, pathname) => {
    if (pathname === "/oauth2/authorize") {
      resumed.push(route.request().url())
      return route.fulfill({ body: "resumed", contentType: "text/html" })
    }
    return route.fulfill({ json: { authentication } })
  })

  await page.goto("/login/password?interaction=../../evil")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/account$/)
  expect(resumed).toEqual([])
})

test("production logout exchanges a CSRF token before revoking the session", async ({ page }) => {
  let logoutCsrf: string | undefined
  await page.route(/^https?:\/\/[^/]+\/(?:realms\/|organization-discovery)/, async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname === "/organization-discovery") return route.fulfill({ json: discovery })
    if (pathname.endsWith("/sessions/csrf")) return route.fulfill({ json: loginCsrfFixture.body })
    if (pathname.endsWith("/sessions/logout")) {
      logoutCsrf = route.request().headers()["x-csrf-token"]
      return route.fulfill({ json: { revoked: true } })
    }
    const anonymous = anonymousLoginContextRouteFulfill(route, pathname)
    if (anonymous !== undefined) return anonymous
    return route.fulfill({ json: { items: [] } })
  })

  await page.goto("/login/logout")
  await page.getByRole("button", { name: "Sign out", exact: true }).click()

  await expect(page.getByRole("heading", { name: "Signed out" })).toBeVisible()
  expect(logoutCsrf).toBe("csrf-e2e")
})

test("a failed realm discovery renders the unavailable state instead of a broken page", async ({ page }) => {
  await page.route(/^https?:\/\/[^/]+\/organization-discovery/, (route) => route.fulfill({ json: { found: false } }))

  await page.goto("/login")

  await expect(page.getByRole("heading", { name: "Start sign-in again" })).toBeVisible()
})

test("production registration and recovery post to realm-scoped endpoints", async ({ page }) => {
  const requests = await loginBackendMock(page, (route, pathname) =>
    pathname.endsWith("/password/register")
      ? route.fulfill({ json: { accepted: true, verificationRequired: true } })
      : route.fulfill({ json: { accepted: true } }),
  )

  await page.goto("/login/register")
  await page.getByLabel("Full name").fill("Alex Stone")
  await page.getByLabel("Email address").fill("alex@acme.example")
  await page.getByLabel("Username").fill("alex")
  await page.getByLabel("New password").fill("correct-horse-battery")
  await page.getByLabel("Confirm password").fill("correct-horse-battery")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page.getByRole("heading", { name: "Confirm your email address" })).toBeVisible()

  await page.goto("/login/password/forgot")
  await page.getByLabel("Email address").fill("alex@acme.example")
  await page.getByRole("button", { name: "Send reset link", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible()

  expect(requests.map((request) => request.pathname)).toContain(`/realms/${realmId}/password/register`)
  expect(requests.map((request) => request.pathname)).toContain(`/realms/${realmId}/password/recovery/request`)
})

test("an external provider start redirects the browser to the provider authorization URL", async ({ page }) => {
  await loginBackendMock(page, (route, pathname) => {
    if (pathname.includes("/external-identity/"))
      return route.fulfill({
        json: {
          authorizationUrl: "https://github.example/login/oauth/authorize?client_id=fixture",
          expiresAt: 2,
          providerId,
        },
      })
    return route.fulfill({ json: {} })
  })
  await page.route(/^https:\/\/github\.example\//, (route) =>
    route.fulfill({ body: "provider", contentType: "text/html" }),
  )

  await page.goto("/login/idp")
  await expect(page.getByRole("heading", { name: "Sign in with GitHub" })).toBeVisible()
  await page.getByRole("button", { name: "Continue with GitHub" }).click()

  await expect(page).toHaveURL(/github\.example/)
})

test("the registration entry point is hidden when the login policy forbids it", async ({ page }) => {
  await page.route(/^https?:\/\/[^/]+\/(?:realms\/|organization-discovery)/, (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname === "/organization-discovery")
      return route.fulfill({ json: { ...discovery, policy: { ...discovery.policy, allowRegistration: false } } })
    const anonymous = anonymousLoginContextRouteFulfill(route, pathname)
    if (anonymous !== undefined) return anonymous
    return route.fulfill({ json: { items: [] } })
  })

  await page.goto("/login")

  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Create an account" })).toBeHidden()
})

test("a direct register route returns to the chooser when the policy forbids registration", async ({ page }) => {
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }), {
    ...discovery,
    policy: { ...discovery.policy, allowRegistration: false },
  })

  await page.goto("/login/register")

  await expect(page).toHaveURL(/\/login\/chooser$/)
  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
})

test("a forced password change routes to the change-required screen and resumes sign-in", async ({ page }) => {
  let signIns = 0
  const requests = await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/password/login")) {
      signIns += 1
      return route.fulfill({
        json: signIns === 1 ? { authentication, passwordChangeRequired: true } : { authentication },
      })
    }
    if (pathname.endsWith("/users/user-1/password")) return route.fulfill({ json: { changed: true } })
    return route.fulfill({ json: { authentication } })
  })

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("old-password")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/password\/change-required$/)
  await expect(page.getByRole("heading", { name: "Change your password" })).toBeVisible()

  await page.getByLabel("Current password").fill("old-password")
  await page.getByLabel("New password", { exact: true }).fill("new-password-1")
  await page.getByLabel("Confirm new password").fill("new-password-1")
  await page.getByRole("button", { name: "Change password", exact: true }).click()

  await expect(page).toHaveURL(/\/account$/)
  const change = requests.find((request) => request.pathname.endsWith("/users/user-1/password"))
  expect(JSON.parse(change?.body ?? "{}")).toMatchObject({
    currentPassword: "old-password",
    newPassword: "new-password-1",
  })
  const signInsAfterChange = requests.filter((request) => request.pathname.endsWith("/password/login"))
  expect(JSON.parse(signInsAfterChange.at(-1)?.body ?? "{}")).toMatchObject({
    identifier: "alex@acme.example",
    password: "new-password-1",
  })
})

test("a forced password change with a pending challenge continues to MFA", async ({ page }) => {
  let signIns = 0
  await loginBackendMock(page, (route, pathname) => {
    if (pathname.endsWith("/password/login")) {
      signIns += 1
      const challenge = {
        challenge: { expiresAt: 600_000, id: "challenge-1", purpose: "login", requiredAssurance: "multi_factor" },
        token: "t".repeat(43),
      }
      return route.fulfill({
        json:
          signIns === 1 ? { authentication, challenge, passwordChangeRequired: true } : { authentication, challenge },
      })
    }
    if (pathname.endsWith("/users/user-1/password")) return route.fulfill({ json: { changed: true } })
    if (pathname.endsWith("/mfa/challenge/complete")) return route.fulfill({ json: { authentication } })
    return route.fulfill({ json: { authentication } })
  })

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("old-password")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/password\/change-required$/)
  await page.getByLabel("Current password").fill("old-password")
  await page.getByLabel("New password", { exact: true }).fill("new-password-1")
  await page.getByLabel("Confirm new password").fill("new-password-1")
  await page.getByRole("button", { name: "Change password", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/mfa$/)
  await page.getByRole("button", { name: "Authenticator app" }).click()
  await page.getByLabel("Verification code").fill("123456")
  await page.getByRole("button", { name: "Verify", exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
})

test("the MFA roster follows the server's factor order", async ({ page }) => {
  await loginBackendMock(
    page,
    (route, pathname) => {
      if (pathname.endsWith("/password/login"))
        return route.fulfill({
          json: {
            authentication,
            challenge: {
              challenge: { expiresAt: 600_000, id: "challenge-1", purpose: "login", requiredAssurance: "multi_factor" },
              token: "t".repeat(43),
            },
          },
        })
      return route.fulfill({ json: { authentication } })
    },
    {
      ...discovery,
      policy: {
        ...discovery.policy,
        allowedFactors: ["email_otp", "passkey"],
        preferredFactorOrder: ["email_otp", "passkey"],
      },
    },
  )

  await page.goto("/login/password")
  await page.getByLabel("Full email address or username").fill("alex@acme.example")
  await page.getByLabel("Password", { exact: true }).fill("correct-horse")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()

  await expect(page).toHaveURL(/\/login\/mfa$/)
  const factors = page.getByRole("button", { name: /Email code|Authenticator app|Passkey|Recovery code/ })
  await expect(factors).toHaveCount(3)
  await expect(factors.nth(0)).toContainText("Email code")
  await expect(factors.nth(1)).toContainText("Passkey")
  await expect(factors.nth(2)).toContainText("Recovery code")
})

test("reloading the second-factor page offers to start sign-in again for the same OIDC request", async ({ page }) => {
  const handle = "a".repeat(43)
  const resumeQuery = `interaction=${handle}&return_to=%2Foauth2%2Fauthorize%3Finteraction%3D${handle}`
  await loginBackendMock(page, (route) => route.fulfill({ json: { authentication } }))

  await page.goto(`/login/mfa?${resumeQuery}&mfa_challenge=${"r".repeat(43)}`)
  await expect(page.getByRole("button", { name: /^Authenticator app/ })).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "Start sign-in again" }).click()

  await expect(page.getByRole("heading", { name: "Choose a method" })).toBeVisible()
  expect(new URL(page.url()).search).toBe(`?${resumeQuery}`)
})

import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { resultCreate } from "../../platform/errors/resultCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"

type SentMail = { readonly recipient: string; readonly text: string }

const systemSecret = "email-otp-mfa-system-secret"
const domain = "mfa-email.example.com"
const baseUrl = `https://${domain}`

async function waitFor<T>(read: () => T | undefined): Promise<T> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read()
    if (value !== undefined) return value
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error("The expected MFA email was not delivered.")
}

function codeFromRenderedText(text: string): string {
  const body = JSON.parse(text) as { code?: unknown }
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) throw new Error("The mail did not carry a code.")
  return body.code
}

// Registers a password user with a verified email, sets MFA to required (no TOTP enrolled),
// signs in with the password and returns the MFA login challenge token.
async function signInToEmailOtpChallenge(
  app: { readonly request: (input: string | Request, init?: RequestInit) => Response | Promise<Response> },
  verificationTokenGet: () => string,
  realmId: string,
) {
  const fetch = (input: string | Request, init?: RequestInit) => app.request(input, init)
  const prefix = `${baseUrl}/realms/${realmId}`
  const post = (path: string, body: object) =>
    fetch(`${prefix}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-authworks-browser-mode": "true" },
      body: JSON.stringify(body),
    })
  const registered = await post("/password/register", {
    email: "mfa-email@example.com",
    userName: "mfa-email",
    password: "Correct Horse 12",
    profile: {},
  })
  expect(registered.status).toBe(200)
  expect((await post("/password/verify-email", { token: verificationTokenGet() })).status).toBe(200)
  const signedIn = await post("/password/login", { identifier: "mfa-email", password: "Correct Horse 12" })
  expect(signedIn.status).toBe(200)
  expect(signedIn.headers.get("set-cookie")).toBeNull()
  const challenge = (await signedIn.json()).challenge as { token: string }
  expect(challenge.token).toHaveLength(43)
  return { challenge, post }
}

async function createComposedApp(options: { readonly directory: string; readonly mail?: SentMail[] }) {
  let verificationToken = ""
  const created = serverApplicationCreate({
    browserMode: true,
    databasePath: join(options.directory, "authworks.sqlite"),
    publicOrigin: baseUrl,
    systemSecret,
    onVerificationToken: ({ token }) => {
      verificationToken = token
    },
    ...(options.mail === undefined
      ? {}
      : {
          emailGenerator: {
            baseUrl: "https://renderer.example.test",
            footer: { homepageText: "Authworks", homepageUrl: baseUrl, hompageSubtitle: "Secure identity" },
            fetch: async (_input: string | URL | Request, init?: RequestInit) => {
              const body = String(init?.body)
              return Response.json({ subject: "Sign-in code", text: body, html: body })
            },
          },
          mailDelivery: {
            deliver: async ({ message, to }: { message: { text: string }; to: string }) => {
              options.mail?.push({ recipient: to, text: message.text })
              return resultCreate(undefined)
            },
          },
        }),
  })
  if (!created.success) throw new Error(created.errorMessage)
  const app = created.data
  const fetch = async (input: string | URL | Request, init?: RequestInit) =>
    app.request(input instanceof Request ? input : input.toString(), init)
  const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
    domain,
    name: "MFA email OTP",
  })
  if (!realm.success) throw new Error(realm.errorMessage)
  const policy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
    body: JSON.stringify({ mode: "required", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
  })
  expect(policy.status).toBe(200)
  return { app, realmId: realm.data.realm.id, verificationTokenGet: () => verificationToken }
}

test("MFA email OTP is delivered by mail and completes the login challenge", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-mfa-email-otp-"))
  const mail: SentMail[] = []
  let stop = () => {}
  try {
    const composed = await createComposedApp({ directory, mail })
    stop = composed.app.stop
    const { challenge, post } = await signInToEmailOtpChallenge(
      composed.app,
      composed.verificationTokenGet,
      composed.realmId,
    )

    const started = await post("/mfa/challenge/email-otp/start", { token: challenge.token })
    expect(started.status).toBe(200)

    const sent = await waitFor(() => mail[0])
    expect(sent.recipient).toBe("mfa-email@example.com")
    const code = codeFromRenderedText(sent.text)
    expect(sent.text).toContain(`${baseUrl}/login`)
    expect(mail).toHaveLength(1)

    const wrongCode = code === "000000" ? "000001" : "000000"
    const wrong = await post("/mfa/challenge/complete", { token: challenge.token, code: wrongCode })
    expect(wrong.status).toBe(401)
    expect((await wrong.json()).error.code).toBe("mfa.unauthorized")

    const completed = await post("/mfa/challenge/complete", { token: challenge.token, code })
    expect(completed.status).toBe(200)
    expect(completed.headers.get("set-cookie")).not.toBeNull()
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})

test("MFA email OTP falls back to the development console mail without SMTP", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-mfa-email-otp-dev-"))
  const logged: SentMail[] = []
  const originalInfo = console.info
  console.info = (...args: unknown[]) => {
    const [label, details] = args as [string, { recipient?: string; text?: string }]
    if (label === "mail delivery disabled (dev)" && details.recipient !== undefined && details.text !== undefined)
      logged.push({ recipient: details.recipient, text: details.text })
  }
  let stop = () => {}
  try {
    const composed = await createComposedApp({ directory })
    stop = composed.app.stop
    const { challenge, post } = await signInToEmailOtpChallenge(
      composed.app,
      composed.verificationTokenGet,
      composed.realmId,
    )

    expect((await post("/mfa/challenge/email-otp/start", { token: challenge.token })).status).toBe(200)

    const logging = await waitFor(() => logged[0])
    expect(logging.recipient).toBe("mfa-email@example.com")
    const code = codeFromRenderedText(logging.text)
    const completed = await post("/mfa/challenge/complete", { token: challenge.token, code })
    expect(completed.status).toBe(200)
  } finally {
    console.info = originalInfo
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})

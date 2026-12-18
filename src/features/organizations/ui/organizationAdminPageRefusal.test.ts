import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { OrganizationAdminAdapter } from "./organizationAdminAdapter.js"

const [{ createRoot }, { organizationAdminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./organizationAdminPageStateCreate.js"),
])

const organizationId = "01900000-0000-7000-8000-000000000011"
const organizationFixture = { id: organizationId, name: "Acme", slug: "acme", status: "active" }

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const passwordPolicyInput = { ...passwordPolicyDefaults, minimumLength: 15 }

const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-organization-refusal" })
  failure.statusCode = statusCode
  return failure
}

const pageCreate = (
  screen: "organizations" | "organization-detail",
  overrides: Partial<Record<keyof OrganizationAdminAdapter, unknown>>,
) =>
  createRoot(() =>
    organizationAdminPageStateCreate({
      adapter: {
        membershipList: async () => resultCreate({ items: [] }),
        organizationGet: async () => resultCreate({ organization: organizationFixture }),
        organizationList: async () => resultCreate({ items: [organizationFixture], nextPageToken: undefined }),
        ...overrides,
      } as unknown as OrganizationAdminAdapter,
      confirm: () => true,
      organizationId: () => organizationId,
      screen: () => screen,
    }),
  )

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-organization-refusal" })
})

describe("organization administration refused actions", () => {
  test("a refused inline action keeps the page ready and shows the refusal inline", async () => {
    const page = pageCreate("organization-detail", {
      membershipUpdate: async () =>
        refusalCreate("membershipUpdate", "The last owner cannot be removed.", "organizations.conflict", 409),
    })
    await settle()
    expect(page.status()).toBe("ready")

    await page.membershipRolesSet("membership-one", ["owner"])

    expect(page.status()).toBe("ready")
    expect(page.actionErrorGet()).toEqual({
      code: "organizations.conflict",
      message: "The last owner cannot be removed.",
      requestId: "req-organization-refusal",
      status: 409,
    })
    expect(page.dialogErrorGet()).toBeUndefined()
  })

  test("a refused create submit keeps the page ready and reports the refusal in the dialog", async () => {
    const page = pageCreate("organizations", {
      organizationCreate: async () =>
        refusalCreate(
          "organizationCreate",
          "An organization with this name already exists.",
          "organizations.duplicate",
          409,
        ),
    })
    await settle()

    const created = await page.organizationCreate("Acme")

    expect(created).toBeUndefined()
    expect(page.status()).toBe("ready")
    expect(page.dialogErrorGet()).toEqual({
      code: "organizations.duplicate",
      message: "An organization with this name already exists.",
      requestId: "req-organization-refusal",
      status: 409,
    })
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a refused provider edit stays in its dialog", async () => {
    const page = pageCreate("organization-detail", {
      providerUpdate: async () =>
        refusalCreate("providerUpdate", "The client secret is invalid.", "providers.invalid", 422),
    })
    await settle()

    const saved = await page.providerEdit("provider-one", { displayName: "Google" })

    expect(saved).toBe(false)
    expect(page.status()).toBe("ready")
    expect(page.dialogErrorGet()?.code).toBe("providers.invalid")
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a step-up refusal of a password policy save asks for a stronger sign-in instead of an inline notice", async () => {
    const page = pageCreate("organization-detail", {
      passwordPolicySet: async () =>
        refusalCreate("passwordPolicySet", "A stronger sign-in is required.", "sessions.assurance-required", 403),
    })
    await settle()

    const saved = await page.passwordPolicySave(passwordPolicyInput)

    expect(saved).toBe(false)
    expect(page.status()).toBe("assurance-required")
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a step-up refusal of a dialog submit asks for a stronger sign-in and does not stay in the dialog", async () => {
    const page = pageCreate("organizations", {
      organizationCreate: async () =>
        refusalCreate(
          "organizationCreate",
          "A stronger sign-in is required.",
          "authorization.insufficient-assurance",
          403,
        ),
    })
    await settle()

    const created = await page.organizationCreate("Acme")

    expect(created).toBeUndefined()
    expect(page.status()).toBe("assurance-required")
    expect(page.dialogErrorGet()).toBeUndefined()
  })

  test("a 401 session-expired refusal ends the page", async () => {
    const expired = refusalCreate("membershipUpdate", "Your session has ended.", "sessions.unauthorized", 401)
    const page = pageCreate("organization-detail", { membershipUpdate: async () => expired })
    await settle()

    await page.membershipRolesSet("membership-one", ["owner"])

    expect(page.status()).toBe("expired")
  })
})

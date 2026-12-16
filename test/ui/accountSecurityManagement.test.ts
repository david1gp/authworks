import { describe, expect, test } from "bun:test"
import { accountRecoveryAccessStateCreate } from "../../src/features/account/ui/accountRecoveryAccessStateCreate.js"
import { accountSecurityProgressStateCreate } from "../../src/features/account/ui/accountSecurityProgressStateCreate.js"
import type { UserAuthenticationMethods } from "../../src/features/users/public/userAuthenticationMethodsSchema.js"
import type { User } from "../../src/features/users/public/userSchema.js"

const methodsCreate = (configured: boolean): UserAuthenticationMethods => ({
  emailOtp: { available: configured },
  passkeys: {
    credentials: configured
      ? [{ id: "passkey-1" } as UserAuthenticationMethods["passkeys"]["credentials"][number]]
      : [],
  },
  password: { available: configured },
  recoveryCodes: { available: configured, generatedAt: configured ? 1 : null, remaining: configured ? 7 : 0 },
  totp: { enrolled: configured, enrollments: [] },
})

const userCreate = (configured: boolean): User =>
  ({
    email: "avery@example.com",
    emailVerified: configured,
    phoneNumber: configured ? "+14155552671" : undefined,
    phoneNumberVerifiedAt: configured ? 1 : undefined,
  }) as User

const progressCreate = (options: {
  readonly backupCodes: number
  readonly identitiesCount: number
  readonly passkeyCount: number
  readonly password: boolean
  readonly phoneVerified: boolean
  readonly totpEnrolled: boolean
}) => {
  const methods = methodsCreate(false)
  const user = userCreate(false)
  return accountSecurityProgressStateCreate({
    identitiesCount: () => options.identitiesCount,
    methods: () => ({
      ...methods,
      emailOtp: { available: true },
      password: { available: options.password },
      recoveryCodes: {
        available: options.backupCodes > 0,
        generatedAt: options.backupCodes > 0 ? 1 : null,
        remaining: options.backupCodes,
      },
      totp: { enrolled: options.totpEnrolled, enrollments: [] },
    }),
    passkeyCount: () => options.passkeyCount,
    user: () => ({
      ...user,
      phoneNumber: "+14155552671",
      phoneNumberVerifiedAt: options.phoneVerified ? 1 : undefined,
    }),
  })
}

describe("account security management", () => {
  test("derives the four recovery-access states", () => {
    const configured = accountRecoveryAccessStateCreate({
      methods: () => methodsCreate(true),
      user: () => userCreate(true),
    })
    expect(configured.statuses()).toEqual([
      { configured: true, detail: "Password set", label: "Password" },
      { configured: true, detail: "avery@example.com verified", label: "Email" },
      { configured: true, detail: "+14155552671 verified", label: "Phone" },
      { configured: true, detail: "7 backup codes remaining", label: "Backup codes" },
    ])

    const missing = accountRecoveryAccessStateCreate({
      methods: () => methodsCreate(false),
      user: () => userCreate(false),
    })
    expect(missing.statuses().map(({ configured: value, detail }) => ({ configured: value, detail }))).toEqual([
      { configured: false, detail: "No password set" },
      { configured: false, detail: "No verified email" },
      { configured: false, detail: "No verified phone" },
      { configured: false, detail: "0 backup codes remaining" },
    ])
  })

  test("counts no configured methods at 0/6", () => {
    const state = progressCreate({
      backupCodes: 0,
      identitiesCount: 0,
      passkeyCount: 0,
      password: false,
      phoneVerified: false,
      totpEnrolled: false,
    })

    expect(state.configuredCount()).toBe(0)
    expect(state.text()).toBe("0/6 methods configured")
    expect(state.accessibleLabel()).toBe("Security setup progress: 0 of 6 methods configured")
    expect(state.width()).toBe("0%")
  })

  test("counts only the six specified method states in a mixed setup", () => {
    const state = progressCreate({
      backupCodes: 0,
      identitiesCount: 0,
      passkeyCount: 2,
      password: true,
      phoneVerified: false,
      totpEnrolled: true,
    })

    expect(state.configuredCount()).toBe(3)
    expect(state.text()).toBe("3/6 methods configured")
    expect(state.accessibleLabel()).toBe("Security setup progress: 3 of 6 methods configured")
    expect(state.width()).toBe("50%")
  })

  test("counts every configured method at 6/6", () => {
    const state = progressCreate({
      backupCodes: 1,
      identitiesCount: 2,
      passkeyCount: 1,
      password: true,
      phoneVerified: true,
      totpEnrolled: true,
    })

    expect(state.configuredCount()).toBe(6)
    expect(state.text()).toBe("6/6 methods configured")
    expect(state.accessibleLabel()).toBe("Security setup progress: 6 of 6 methods configured")
    expect(state.width()).toBe("100%")
  })

  test("lists overview rows in security card order with matching anchors", () => {
    const state = progressCreate({
      backupCodes: 0,
      identitiesCount: 0,
      passkeyCount: 0,
      password: false,
      phoneVerified: true,
      totpEnrolled: false,
    })

    expect(state.items().map((item) => item.label)).toEqual([
      "Passkeys",
      "Authenticator",
      "Linked identities",
      "Password",
      "Backup codes",
      "Phone",
    ])
    expect(state.items().map((item) => item.href)).toEqual([
      "#security-passkeys",
      "#security-factors",
      "#security-identities",
      "#security-password",
      "#security-recovery-codes",
      "#profile",
    ])
    expect(state.items()[5]?.detail).toBe("+14155552671 verified")
  })

  test("renders five security tiles in one 3 + 2 grid that keeps the security grid hook", async () => {
    const management = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityManagement.tsx", import.meta.url),
    ).text()
    const grid = await Bun.file(new URL("../../src/features/account/ui/AccountTileGrid.tsx", import.meta.url)).text()
    const view = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityView.tsx", import.meta.url),
    ).text()

    expect(management).toContain('<AccountTileGrid layout="five" securityGrid>')
    expect(management.match(/<Account(Passkeys|Factors|Identities|Password|RecoveryCodes)Section/g)).toHaveLength(5)
    expect(management).not.toContain("AccountSecurityProgress")
    expect(grid).toContain("data-account-security-grid")
    expect(grid).toContain("md:grid-cols-2")
    expect(grid).toContain("xl:grid-cols-6")
    expect(grid).toContain('props.layout === "five"')
    expect(
      await Bun.file(new URL("../../src/features/account/ui/AccountSecurityProgress.tsx", import.meta.url)).exists(),
    ).toBe(true)
    expect(view).toContain("<AccountSecurityManagement")
    expect(view).not.toContain("AccountSecurityOverview")
  })

  test("renders the card headers only after a successful load so no alert badge flashes while loading", async () => {
    const view = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityView.tsx", import.meta.url),
    ).text()
    const boundary = await Bun.file(
      new URL("../../src/features/account/ui/AccountStateBoundary.tsx", import.meta.url),
    ).text()

    // The cards are boundary children, and the boundary only renders them in the ready state.
    // A pending or failed load therefore never shows a "not configured" alert badge.
    expect(view).toContain("<AccountStateBoundary")
    expect(view.indexOf("<AccountStateBoundary")).toBeLessThan(view.indexOf("<AccountSecurityManagement"))
    expect(boundary).toContain('when={props.state === "ready"}')
    expect(boundary).toContain('when={props.state === "loading"}')
    expect(view).toContain('if (props.state.status() === "loading") return "loading" as const')
    expect(view).toContain('if (props.state.status() === "error") return "error" as const')
  })

  test("exposes progress semantics and a labelled button that reveals the method list", async () => {
    const progress = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityProgress.tsx", import.meta.url),
    ).text()

    expect(progress).toContain('role="progressbar"')
    expect(progress).toContain("aria-valuemin={0}")
    expect(progress).toContain("aria-valuemax={6}")
    expect(progress).toContain("aria-valuenow={props.state.configuredCount()}")
    expect(progress).toContain("aria-label={props.state.accessibleLabel()}")
    expect(progress).toContain("style={{ width: props.state.width() }}")
    expect(progress).toContain("transition-[width]")
    expect(progress).toContain("motion-reduce:transition-none")
    expect(progress).toContain("aria-expanded={open.get()")
    expect(progress).toContain("aria-controls={listId}")
    expect(progress).toContain("mdiFormatListBulleted")
    expect(progress).toContain('"account.security.methodsHide" : "account.security.methodsShow"')
    expect(progress).not.toContain("<details")
    expect(progress).toContain("href={item.href}")
    expect(progress).toContain("props.state.items()")
    expect(progress).toContain('messageTranslate("account.security.recoveryMfa")')
    expect(progress).toContain("{props.state.text()}")
    expect(progress).not.toContain("AuthenticatedSection")
  })

  test("titles every security tile, shows its status once and keeps one action per tile", async () => {
    const sources = await Promise.all(
      [
        "AccountPasskeysSection",
        "AccountFactorsSection",
        "AccountIdentitiesSection",
        "AccountPasswordSection",
        "AccountRecoveryCodesSection",
      ].map((name) => Bun.file(new URL(`../../src/features/account/ui/${name}.tsx`, import.meta.url)).text()),
    )

    expect(sources[0]).toContain('title={messageTranslate("shell.nav.passkeys")}')
    expect(sources[1]).toContain('title={messageTranslate("account.factors.authenticator")}')
    expect(sources[2]).toContain('title={messageTranslate("shell.nav.linkedIdentities")}')
    expect(sources[3]).toContain('title={messageTranslate("shell.nav.password")}')
    expect(sources[4]).toContain('title={messageTranslate("shell.nav.recoveryCodes")}')
    for (const source of sources) {
      expect(source).toContain("<AccountPanel")
      expect(source).toContain("status={")
      expect(source).toContain("facts={state.summaryFacts()}")
      expect(source).not.toContain("<AccountDisclosure")
    }
    expect(sources[0]).toContain("id={accountSecuritySectionIds.passkeys}")
    expect(sources[1]).toContain("id={accountSecuritySectionIds.factors}")
    expect(sources[2]).toContain("id={accountSecuritySectionIds.identities}")
    expect(sources[3]).toContain("id={accountSecuritySectionIds.password}")
    expect(sources[4]).toContain("id={accountSecuritySectionIds.recoveryCodes}")
    for (const source of sources.slice(0, 3))
      expect(source).toContain('manageLabel={messageTranslate("account.tile.manage")}')
    expect(sources[3]).toContain("tileAction={props.action}")
    expect(sources[4]).toContain("tileAction={")
    expect(sources[4]).toContain("<AuthenticatedDialog")
    expect(sources[4]).toContain("onClick={props.state.recoveryCodesGenerate}")
    expect(sources[4]).toContain('data-one-time-secret="recovery-codes"')
    expect(sources[4]).not.toContain("AccountEmailAddressView")
    expect(sources[4]).not.toContain("AccountProfilePhoneSection")
  })

  test("provides authenticator setup, edit, removal, and step-up dialogs", async () => {
    const factors = await Bun.file(
      new URL("../../src/features/account/ui/AccountFactorsSection.tsx", import.meta.url),
    ).text()

    expect(factors).toContain("account.factors.description")
    expect(factors).toContain("account.factors.emailOtp")
    expect(factors).toContain("account.factors.passkeys")
    expect(factors).not.toContain("account.factors.recovery")
    expect(factors.match(/<AuthenticatedDialog/g)).toHaveLength(3)
    expect(factors).toContain("open={props.state.totpDialogOpen()}")
    expect(factors).toContain("onOpenChange={props.state.totpDialogOpenSet}")
    // The add action sits in the opened area's header and only opens the setup dialog.
    expect(factors).toContain('label={messageTranslate("account.factors.addTotp")}')
    expect(factors).toContain("onClick={() => props.state.totpDialogOpenSet(true)}")
    expect(factors).toContain('disabled={props.state.pendingId()?.startsWith("totp:")}')
    expect(factors.indexOf("props.state.totpSetup()")).toBeGreaterThan(
      factors.indexOf("open={props.state.totpDialogOpen()}"),
    )
    expect(factors).toContain("{setup().secret}")
    expect(factors).toContain("{setup().otpauthUri}")
    expect(factors).toContain("props.state.totpError()")
    expect(factors).toContain("state.startPending()")
    expect(factors).toContain("onClick={props.state.totpSetupDismiss}")
    expect(factors).toContain("state.renameRemove(enrollment.id)")
    expect(factors).toContain("state.renameSubmit")
    expect(factors).toContain("state.stepUpSubmit")
    expect(factors).toContain("props.state.totpRemoveStepUpStart")
    expect(
      await Bun.file(new URL("../../src/features/account/ui/AccountSecurityOverview.tsx", import.meta.url)).exists(),
    ).toBe(false)
  })

  test("shows the one status as a state icon with screen reader text", async () => {
    const status = await Bun.file(
      new URL("../../src/features/account/ui/AccountPanelStatus.tsx", import.meta.url),
    ).text()

    expect(status).toContain("mdiCheckCircleOutline")
    expect(status).toContain("mdiAlertCircleOutline")
    expect(status).toContain('aria-hidden="true"')
    expect(status).toContain('class="sr-only"')
    expect(status).toContain("text-success")
    expect(status).toContain("text-danger")
  })

  test("loads all existing security resources for the consolidated production card grid", async () => {
    const state = await Bun.file(
      new URL("../../src/features/account/ui/accountSecurityProductionStateCreate.ts", import.meta.url),
    ).text()

    const overviewBlock = state.slice(
      state.indexOf('if (screen === "overview")'),
      state.indexOf('if (screen === "sessions")'),
    )
    expect(overviewBlock).toContain("api.methodsGet(realmId)")
    expect(overviewBlock).toContain("userMeGet(realmId)")
    expect(overviewBlock).toContain("api.passkeyList(realmId)")
    expect(overviewBlock).toContain("api.identitiesList(realmId)")
    expect(overviewBlock).toContain("api.identityProvidersList(realmId)")
  })
})

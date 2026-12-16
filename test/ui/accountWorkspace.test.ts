import { describe, expect, mock, test } from "bun:test"
import { flush, createRoot } from "solid-js"

mock.module("@solidjs/router", () => ({
  useLocation: () => ({ hash: "", pathname: "/account", search: "" }),
  // Bun keeps the first router mock of a test run, so this mock has to carry every export the
  // account modules import. Without `useNavigate` the linked identities and recovery codes
  // modules fail to link in the same process.
  useNavigate: () => () => undefined,
}))

import { accountWorkspaceSectionIds } from "../../src/features/account/ui/accountWorkspaceSectionIds.js"

const { productionAuthenticatedShellStateCreate } = await import(
  "../../src/ui/production/productionAuthenticatedShellStateCreate.js"
)

describe("account workspace", () => {
  test("keeps stable anchors for every workspace section", () => {
    expect(accountWorkspaceSectionIds).toEqual({
      access: "access",
      dangerZone: "danger-zone",
      devicesApplications: "devices-applications",
      profile: "profile",
      security: "security",
    })
    expect(new Set(Object.values(accountWorkspaceSectionIds)).size).toBe(5)
  })

  test("renders every area as one summary tile with a bare accent icon carrying one status badge and one action button", async () => {
    const panel = await Bun.file(new URL("../../src/features/account/ui/AccountPanel.tsx", import.meta.url)).text()
    const status = await Bun.file(new URL("../../src/features/account/ui/AccountPanelIcon.tsx", import.meta.url)).text()
    const facts = await Bun.file(new URL("../../src/features/account/ui/AccountPanelFacts.tsx", import.meta.url)).text()
    const grid = await Bun.file(new URL("../../src/features/account/ui/AccountTileGrid.tsx", import.meta.url)).text()

    flush()
    // Bare 32px accent line icon without a tinted box; the danger tile is red.
    expect(panel).not.toContain("bg-accent/10")
    expect(status).toContain('"text-danger" : "text-accent"')
    expect(status).toContain('class="size-8"')
    // The status renders once, as a badge on the icon with screen reader text, never as a second badge.
    expect(panel.match(/<AccountPanelIcon/g)).toHaveLength(1)
    expect(panel).not.toContain("<AccountPanelStatus")
    expect(status).toContain('class="sr-only"')
    // One action button: Manage toggles the area (tune icon, chevron, aria-expanded/controls), anything else is a direct action.
    expect(panel).toContain("mdiTune")
    expect(panel).toContain("mdiChevronUp")
    expect(panel).toContain("mdiChevronDown")
    expect(panel).toContain("aria-controls={areaId}")
    expect(panel).toContain('aria-expanded={open.get() ? "true" : "false"}')
    expect(panel).toContain("hidden={!open.get()}")
    expect(panel).toContain("{props.tileAction}")
    expect(panel).toContain('class="contents"')
    // The read-only facts line keeps every segment whole.
    expect(facts).toContain("whitespace-nowrap")
    expect(facts).toContain("data-account-facts")
    expect(grid).toContain("md:grid-cols-2")
    expect(grid).toContain("[grid-auto-flow:row_dense]")
  })

  test("renders every section heading as a clickable permalink to its stable anchor", async () => {
    const heading = await Bun.file(
      new URL("../../src/features/account/ui/AccountSectionAnchorHeading.tsx", import.meta.url),
    ).text()

    flush()
    expect(heading).toContain("href={`#${props.id}`}")
    expect(heading).toContain("id={`account-workspace-${props.id}-title`}")
    expect(heading).toContain("focus-visible:ring-2")
    expect(heading).not.toContain("description")

    const workspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspace.tsx", import.meta.url),
    ).text()

    flush()
    expect(workspace.match(/<AccountSectionAnchorHeading/g)).toHaveLength(5)
    expect(workspace).not.toContain("Description")
    expect(workspace).not.toContain("description=")
    for (const id of Object.values(accountWorkspaceSectionIds)) {
      expect(workspace).toContain("id={accountWorkspaceSectionIds.")
      expect(workspace).toContain(`aria-labelledby="account-workspace-${id}-title"`)
    }
  })

  test("keeps the account workspace free of shell chrome and section navigation", async () => {
    const shell = await Bun.file(
      new URL("../../src/ui/production/ProductionAuthenticatedShell.tsx", import.meta.url),
    ).text()

    flush()
    expect(shell).not.toContain("AccountSectionNav")
    // Only contextual shells render the suite frame (sidebar and mobile top bar); the account shell has no
    // chrome, and the language/theme/sign-out toolbar lives in the compact account header.
    expect(shell).toContain("when={state.isContextual()}")
    expect(shell).not.toContain("data-account-toolbar")

    const workspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspace.tsx", import.meta.url),
    ).text()
    flush()
    expect(workspace).toContain("<AccountPageHeader")
    expect(workspace).toContain("actions={props.headerActions}")

    const toolbar = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceToolbar.tsx", import.meta.url),
    ).text()
    flush()
    expect(toolbar).toContain("data-account-toolbar")
    expect(toolbar).toContain("<LanguageSelector")
    expect(toolbar).toContain("<ThemeButton />")
    expect(toolbar).toContain("/login/logout")
  })

  test("shares profile and overview security state across the composed account page", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceProductionAdapter.tsx", import.meta.url),
    ).text()
    const stateSource = await Bun.file(
      new URL("../../src/features/account/ui/accountWorkspaceProductionAdapterStateCreate.ts", import.meta.url),
    ).text()

    flush()
    expect(source).toContain("const state = accountWorkspaceProductionAdapterStateCreate(() => props.realmId)")
    expect(source).toContain("securityProgress={state.securityProgress}")
    // The profile slot mounts one overview adapter. The email and phone cards live inside it, so
    // a second adapter would duplicate them and mount a second confirmation dialog.
    expect(source.match(/<AccountProductionAdapter kind="overview"/g)).toHaveLength(1)
    expect(source).not.toContain('kind="email"')
    expect(source).not.toContain("renderConfirmation")
    expect(source).toContain("state={state.security}")
    expect(stateSource).toContain('accountProductionAdapterStateCreate(() => "overview"')
    expect(stateSource).toContain("accountSecurityProgressStateCreate({")
    expect(stateSource).toContain("methods: security.methods")
    expect(stateSource).toContain("passkeyCount: () => security.passkeys().length")
  })

  test("renders the demo landing page with the shared workspace and fixture-backed adapters", async () => {
    const screen = await Bun.file(
      new URL("../../src/features/account/ui/AccountDemoScreen.tsx", import.meta.url),
    ).text()
    const demoWorkspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceDemoAdapter.tsx", import.meta.url),
    ).text()
    const productionWorkspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceProductionAdapter.tsx", import.meta.url),
    ).text()

    flush()
    expect(screen).toContain("<AccountWorkspaceDemoAdapter />")
    expect(demoWorkspace).toContain("<AccountWorkspace")
    // The demo workspace mounts one profile adapter; the contact tiles are part of it.
    expect(demoWorkspace.match(/kind="overview"/g)).toHaveLength(1)
    expect(demoWorkspace).not.toContain('kind="email"')
    expect(demoWorkspace).not.toContain("renderConfirmation")
    expect(demoWorkspace).toContain('screen="overview"')
    expect(demoWorkspace).toContain('screen="devices"')
    expect(demoWorkspace).toContain('screen="organizations"')
    expect(demoWorkspace).toContain('screen="consents"')
    expect(demoWorkspace).not.toContain("ProductionAdapter")
    expect(productionWorkspace).toContain("<AccountWorkspace")
    expect(productionWorkspace).toContain('screen="devices"')
    // Tiles of one section share one grid, so an opened area spans the whole row.
    for (const source of [demoWorkspace, productionWorkspace]) {
      expect(source).toContain('<AccountTileGrid layout="halves">')
      expect(source).toContain("<AccountExportCard")
    }
  })

  test("uses one organization selector and selected panel for the production and demo access compositions", async () => {
    const production = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceProductionAdapter.tsx", import.meta.url),
    ).text()
    const demo = await Bun.file(
      new URL("../../src/features/account/ui/AccountAccessDemoAdapter.tsx", import.meta.url),
    ).text()
    const accessView = await Bun.file(
      new URL("../../src/features/account/ui/AccountOrganizationAccessView.tsx", import.meta.url),
    ).text()

    flush()
    expect(production).toContain("<AccountOrganizationAccessProductionAdapter />")
    expect(production).not.toContain('screen="organizations"')
    expect(production).not.toContain('screen="effective-access"')
    expect(demo).toContain("<AccountOrganizationAccessDemoAdapter organizationState={state} />")
    expect(demo).not.toContain("<AccountOrganizationsView")
    expect(demo).not.toContain("<AccountEffectiveAccessView")
    expect(accessView).toContain("<AccountOrganizationSelector")
    expect(accessView).toContain("<AccountOrganizationPanel")
  })

  test("keeps all account organization destinations read-only without removing session APIs", async () => {
    const files = await Promise.all(
      [
        "AccountOrganizationAccessView",
        "AccountOrganizationPanel",
        "AccountOrganizationAccessDemoAdapter",
        "AccountOrganizationAccessProductionAdapter",
        "AccountAccessProductionAdapter",
        "AccountInvitationsView",
      ].map((name) => Bun.file(new URL(`../../src/features/account/ui/${name}.tsx`, import.meta.url)).text()),
    )
    const [view, panel, demo, production, destination, invitations] = files

    flush()
    expect(view).toContain("<AccountPanel")
    expect(view).toContain("facts={state.organizationFacts()}")
    expect(view).toContain("<AccountOrganizationSelector")
    expect(destination).toContain("<AccountOrganizationAccessProductionAdapter />")
    expect(invitations).toContain('messageTranslate("shell.nav.organizations")')
    for (const source of [view, panel, demo, production, destination, invitations]) {
      expect(source).not.toContain("organizationSwitch")
      expect(source).not.toContain("onOrganizationActivate")
      expect(source).not.toContain('messageTranslate("account.access.switchOrganization")')
      expect(source).not.toContain('messageTranslate("account.access.makeActiveOrganization")')
    }
  })

  test("consolidates profile identity into one summary without a redundant sign-in card", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfileView.tsx", import.meta.url),
    ).text()

    flush()
    expect(source).toContain("<AccountProfileIdentityStrip")
    expect(source).not.toContain("account.profile.signInTitle")
    expect(source).not.toContain("account.profile.signInDescription")
  })

  test("keeps identity details always visible while personal details are edited only in a dialog", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfileView.tsx", import.meta.url),
    ).text()
    const overview = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfileIdentityStrip.tsx", import.meta.url),
    ).text()

    flush()
    // Personal information is one summary tile whose Edit button opens the existing dialog.
    expect(source).toContain("facts={state.personalFacts()}")
    expect(source).toContain("<AccountTileAction")
    expect(source).toContain('label={messageTranslate("account.tile.edit")}')
    expect(source).toContain("onClick={() => props.onProfileDialogOpenChange(true)}")
    expect(source).toContain("mdiAccountDetailsOutline")
    expect(source).not.toContain("<AccountDisclosure")
    expect(source).not.toContain("<AuthenticatedFieldList")
    expect(source.indexOf("<AuthenticatedDialog")).toBeLessThan(source.indexOf("<form"))
    expect(source).toContain("onOpenChange={props.onProfileDialogOpenChange}")
    // Personal information, email and phone share one tile grid under the profile card.
    expect(source).toContain("<AccountTileGrid>")
    expect(source.match(/<AccountEmailAddressView/g)).toHaveLength(1)
    expect(source.match(/<AccountProfilePhoneSection/g)).toHaveLength(1)
    expect(source.indexOf("<AccountEmailAddressView")).toBeLessThan(source.indexOf("<AccountProfilePhoneSection"))
    expect(source).not.toContain("<AccountProfilePictureField")
    expect(source).not.toContain("nickNameHint")

    // The profile card: identity left, bounded multi-factor block right behind a vertical divider
    // that becomes a horizontal one below md.
    expect(overview).toContain("<AccountProfilePictureField")
    expect(overview).not.toContain("<AccountDisclosure")
    expect(overview).toContain("rounded-panel")
    expect(overview).toContain("md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")
    expect(overview).toContain("md:border-s")
    expect(overview).toContain("border-t")
    expect(overview).toContain("md:border-t-0")
    expect(overview).not.toContain("account.profile.signInTitle")
    expect(overview).not.toContain("account.profile.signInDescription")
    expect(overview.match(/<AccountIdentityCopyButton/g)).toHaveLength(4)
    expect(overview).toContain("<AccountSecurityProgress state={props.securityProgress} />")
    expect(overview.indexOf("account.profile.displayName")).toBeLessThan(
      overview.indexOf("<AccountSecurityProgress state={props.securityProgress} />"),
    )
    // Without a renderable picture (unset or failed to load) the placeholder icon stays; a loaded picture renders.
    const pictureField = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfilePictureField.tsx", import.meta.url),
    ).text()
    flush()
    expect(pictureField).toContain("props.url && !state.pictureFailed()")
  })

  test("offers labeled icon-only identity copy controls with announced success and failure", async () => {
    const copy = await Bun.file(
      new URL("../../src/features/account/ui/AccountIdentityCopyButton.tsx", import.meta.url),
    ).text()
    flush()
    expect(copy).toContain("<ButtonIconOnly")
    expect(copy).toContain('aria-label={messageTranslate("account.profile.copy"')
    expect(copy).toContain('aria-live="polite"')
    expect(copy).toContain('role="status"')
    expect(copy).toContain('messageTranslate("account.profile.copied"')
    expect(copy).toContain('messageTranslate("account.profile.copyFailed"')
  })

  test("gives the authenticated workspace a wider desktop container that still stacks on mobile", async () => {
    const shell = await Bun.file(
      new URL("../../src/ui/production/ProductionAuthenticatedShell.tsx", import.meta.url),
    ).text()

    flush()
    expect(shell).toContain("max-w-[1760px]")
    expect(shell).not.toContain("max-w-[1400px]")
    expect(shell).toContain("px-4 py-4 md:px-6")

    const demoScreen = await Bun.file(
      new URL("../../src/features/account/ui/AccountDemoScreen.tsx", import.meta.url),
    ).text()
    flush()
    expect(demoScreen).toContain("max-w-[1760px]")
  })

  test("stages picture selection inside an accessible dialog before saving", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfilePictureField.tsx", import.meta.url),
    ).text()

    // Exactly one native file input, visually hidden, removed from the tab order, and hidden from
    // the accessibility tree so it is not exposed as a second "Choose a picture file" button.
    flush()
    expect(source.match(/type="file"/g)).toHaveLength(1)
    expect(source).toContain('class="sr-only"')
    expect(source).toContain("tabindex={-1}")
    expect(source).toContain('aria-hidden="true"')
    expect(source).not.toMatch(/<input[^>]*aria-label/s)
    expect(source).toContain("<AuthenticatedDialog")
    expect(source).toContain("onOpenChange={state.openChange}")
    expect(source).toContain("onClick={state.save}")
    expect(source).toContain("state.previewUrl()")
    // The dropzone is the single keyboard-operable picker trigger.
    expect(source.match(/role="button"/g)).toHaveLength(1)
    expect(source.match(/onClick=\{state\.openFilePicker\}/g)).toHaveLength(1)
    expect(source).toContain("onKeyDown={state.onKeyDown}")
    expect(source).toContain("tabindex={state.busy() ? -1 : 0}")
    // Replacement and removal states remain available.
    expect(source).toContain('messageTranslate("account.profile.pictureChange")')
    expect(source).toContain('messageTranslate("account.profile.pictureRemove")')
  })

  test("renders the title once through the compact account header and no second heading", async () => {
    const source = await Bun.file(new URL("../../src/features/account/ui/AccountWorkspace.tsx", import.meta.url)).text()
    const header = await Bun.file(
      new URL("../../src/features/account/ui/AccountPageHeader.tsx", import.meta.url),
    ).text()

    flush()
    expect(source).not.toContain("<h1")
    expect(source).toContain('title={messageTranslate("shell.nav.account")}')
    expect(source).not.toContain("AuthenticatedPageHeader")
    expect(header.match(/<h1/g)).toHaveLength(1)
  })

  test("lists every authenticator enrollment as a row of the Manage area and keeps add in its header", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountFactorsSection.tsx", import.meta.url),
    ).text()

    flush()
    expect(source).toContain("const state = accountFactorsSectionStateCreate(() => props.state)")
    expect(source).toContain("<AccountPanel")
    expect(source).toContain('title={messageTranslate("account.factors.authenticator")}')
    expect(source).toContain(
      'status={messageTranslate(state.enrolled() ? "account.status.configured" : "account.status.notConfigured")}',
    )
    expect(source).toContain('statusTone={state.enrolled() ? "success" : "danger"}')
    expect(source).toContain("facts={state.summaryFacts()}")
    expect(source).toContain('manageLabel={messageTranslate("account.tile.manage")}')
    expect(source).not.toContain("<AccountDisclosure")
    expect(source.indexOf("description={messageTranslate(")).toBeLessThan(
      source.indexOf("<For each={state.enrollments()}>"),
    )
    expect(source).toContain("<For each={state.enrollments()}>")
    expect(source).toContain("title={enrollment.label}")
    expect(source).toContain('enrollment.status === "active"')
    expect(source).toContain("state.renameRemove(enrollment.id)")
    // Pending enrollments expose only removal: an unconfirmed setup is discarded without step-up, while the
    // rename form stays exclusive to active authenticators.
    expect(source).toContain('when={enrollment.status === "active"}')
    expect(source).toContain("<Show when={props.state.totpSetup()}>")
    expect(source.match(/<AuthenticatedDialog/g)).toHaveLength(3)
    // The add flow stays reachable regardless of how many enrollments already exist.
    expect(source.match(/label=\{messageTranslate\("account\.factors\.addTotp"\)\}/g)).toHaveLength(1)
    const catalog = await Bun.file(new URL("../../src/ui/i18n/model/englishCatalog.ts", import.meta.url)).text()
    flush()
    expect(catalog).toContain('"account.factors.authenticator": "Authenticator"')
    expect(catalog).toContain('"account.status.configured": "Configured"')
    expect(catalog).toContain('"account.status.notConfigured": "Not configured"')
  })

  test("keeps security data and actions inside five summary tiles", async () => {
    const sources = [
      "AccountPasskeysSection",
      "AccountFactorsSection",
      "AccountIdentitiesSection",
      "AccountPasswordSection",
      "AccountRecoveryCodesSection",
    ]
    for (const name of sources) {
      const source = await Bun.file(new URL(`../../src/features/account/ui/${name}.tsx`, import.meta.url)).text()
      expect(source.match(/<AccountPanel/g)).toHaveLength(1)
      expect(source).not.toContain("<AccountDisclosure")
      expect(source).not.toContain("AccountSplitColumns")
      expect(source).not.toContain("ProductionStatePanel")
    }

    const workspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceProductionAdapter.tsx", import.meta.url),
    ).text()
    flush()
    expect(workspace.match(/screen="overview"/g)).toHaveLength(1)
    expect(workspace).toContain("passwordActionOnly")
    expect(workspace).toContain("hasPassword={() => state.security.methods().password.available}")
    expect(workspace).not.toContain('screen="passkeys"')
    expect(workspace).not.toContain('screen="factors"')
    expect(workspace).not.toContain('screen="recovery-codes"')
    expect(workspace).not.toContain('screen="identities"')
  })

  test("keeps exactly one add control per security area without duplicating it across tiles", async () => {
    const passkeys = await Bun.file(
      new URL("../../src/features/account/ui/AccountPasskeysSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(passkeys.match(/onClick=\{\(\) => void passkeyAdd\(\)\}/g)).toHaveLength(1)
    // The add action lives in the opened area's header and is not rendered twice.
    expect(passkeys).not.toContain("AuthenticatedToolbar")
    expect(passkeys).toContain('messageTranslate("account.passkeys.empty")')

    const factors = await Bun.file(
      new URL("../../src/features/account/ui/AccountFactorsSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(factors.match(/onClick=\{\(\) => props\.state\.totpDialogOpenSet\(true\)\}/g)).toHaveLength(1)
    expect(factors).toContain("state.renameRemove(enrollment.id)")

    const identities = await Bun.file(
      new URL("../../src/features/account/ui/AccountIdentitiesSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(identities.match(/onClick=\{\(\) => props\.state\.identityLinkStart\(provider\.id\)\}/g)).toHaveLength(1)
    expect(identities).toContain('messageTranslate("account.identities.empty")')

    const phone = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfilePhoneSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(phone.match(/onSubmit=\{props\.onStart\}/g)).toHaveLength(1)
    expect(phone).toContain('messageTranslate("account.profile.verificationPending")')

    const email = await Bun.file(
      new URL("../../src/features/account/ui/AccountEmailAddressView.tsx", import.meta.url),
    ).text()
    flush()
    expect(email.match(/onSubmit=\{props\.onAddStart\}/g)).toHaveLength(1)
    expect(email.match(/onClick=\{\(\) => props\.onPrimarySet\(address\.id\)\}/g)).toHaveLength(1)
    expect(email.match(/onClick=\{\(\) => props\.onRemove\(address\.id\)\}/g)).toHaveLength(1)
  })

  test("adds existing MDI icons to the refined account section headings", async () => {
    const expectedIcons = {
      AccountEmailAddressView: "mdiEmailOutline",
      AccountFactorsSection: "mdiCellphoneKey",
      AccountIdentitiesSection: "mdiLinkVariant",
      AccountPasskeysSection: "mdiFingerprint",
      AccountProfilePhoneSection: "mdiPhoneOutline",
      AccountRecoveryCodesSection: "mdiBackupRestore",
    }

    for (const [name, icon] of Object.entries(expectedIcons)) {
      const source = await Bun.file(new URL(`../../src/features/account/ui/${name}.tsx`, import.meta.url)).text()
      expect(source).toContain(`icon={${icon}}`)
    }
  })

  test("renders contact methods as two tiles in the profile grid with dialog-only add flows", async () => {
    const profile = await Bun.file(
      new URL("../../src/features/account/ui/AccountProfileView.tsx", import.meta.url),
    ).text()

    flush()
    // Email addresses first, then phone numbers, each rendered exactly once.
    expect(profile).toContain('<AccountTileGrid layout="halves">{contactCards()}</AccountTileGrid>')
    expect(profile.indexOf("<AccountEmailAddressView")).toBeLessThan(profile.indexOf("<AccountProfilePhoneSection"))
    expect(profile.match(/<AccountProfilePhoneSection/g)).toHaveLength(1)
    expect(profile.match(/<AccountEmailAddressView/g)).toHaveLength(1)
    expect(profile).not.toContain("AccountSplitColumns")

    for (const name of ["AccountEmailAddressView", "AccountProfilePhoneSection"]) {
      const source = await Bun.file(new URL(`../../src/features/account/ui/${name}.tsx`, import.meta.url)).text()

      expect(source.match(/<AccountPanel/g)).toHaveLength(1)
      expect(source.match(/<AuthenticatedDialog/g)).toHaveLength(1)
      expect(source).toContain("onOpenChange={props.onAddDialogOpenChange}")
      expect(source).toContain("open={props.addDialogOpen}")
      // No always-visible add form outside the dialog.
      expect(source.indexOf("<AuthenticatedDialog")).toBeLessThan(source.indexOf("<form"))
      expect(source).not.toContain("<ProductionStatePanel")
    }
    // Only the email tile has a management list; the phone tile's one action opens its dialog directly.
    const email = await Bun.file(
      new URL("../../src/features/account/ui/AccountEmailAddressView.tsx", import.meta.url),
    ).text()
    expect(email).toContain('class="m-0 list-none divide-y divide-border-subtle p-0"')
    expect(email).toContain("aria-label={messageTranslate(")
  })

  test("loads the email address list for the page kinds that show the email card", async () => {
    const state = await Bun.file(
      new URL("../../src/features/account/ui/accountPageStateCreate.ts", import.meta.url),
    ).text()

    // The overview row shows the email card, so its state loads the address list too.
    flush()
    expect(state).toContain('loadKind === "email" || loadKind === "overview"')
    expect(state).toContain("options.adapter.emailAddressList()")
  })

  test("removes the contact-method filler empty-state copy from the catalog", async () => {
    const catalog = await Bun.file(new URL("../../src/ui/i18n/model/englishCatalog.ts", import.meta.url)).text()

    flush()
    expect(catalog).not.toContain("No verified phone number added")
    expect(catalog).not.toContain("account.profile.phoneNotAdded")
    expect(catalog).toContain('"account.profile.phoneNumbers": "Phone numbers"')
    expect(catalog).toContain('"account.profile.emailAddresses": "Email addresses"')
  })

  test("closing an add dialog abandons its in-flight contact-method challenge", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/accountPageStateCreate.ts", import.meta.url),
    ).text()

    flush()
    expect(source).toContain("const emailAddDialogOpenSet = (open: boolean) => {")
    expect(source).toContain("if (!open) emailAddressAddCancel()")
    expect(source).toContain("const phoneAddDialogOpenSet = (open: boolean) => {")
    expect(source).toContain("phoneChangeCancel()")
    // A successful verification closes its dialog so the refreshed list is visible.
    expect(source).toContain('emailStatus.set("success")\n    emailAddDialogOpen.set(false)')
    expect(source).toContain('phoneStatus.set("success")\n    phoneAddDialogOpen.set(false)')
    // The emailed verification link reopens the dialog on its code step.
    expect(source).toContain("emailAddDialogOpen.set(true)")
  })

  test("keeps password status and action aligned while rendering the change form only in a dialog", async () => {
    const view = await Bun.file(
      new URL("../../src/features/account/ui/AccountPasswordView.tsx", import.meta.url),
    ).text()

    flush()
    expect(view).toContain("sm:grid-cols-[minmax(0,1fr)_auto]")
    expect(view.match(/<AuthenticatedDialog/g)).toHaveLength(1)
    expect(view).toContain("onOpenChange={props.onDialogOpenChange}")
    expect(view).toContain("open={props.dialogOpen}")
    expect(view.indexOf("<AuthenticatedDialog")).toBeLessThan(view.indexOf("<form"))
    expect(view.indexOf('description={messageTranslate("account.password.description")}')).toBeGreaterThan(
      view.indexOf("<AuthenticatedDialog"),
    )

    const state = await Bun.file(
      new URL("../../src/features/account/ui/accountPageStateCreate.ts", import.meta.url),
    ).text()
    flush()
    expect(state).toContain("const passwordDialogOpenSet = (open: boolean) => {")
    expect(state).toContain('currentPassword.set("")')
    expect(state).toContain('newPassword.set("")')
    expect(state).toContain('confirmPassword.set("")')
  })

  test("places sessions, applications and activity as three tiles in one grid", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspaceProductionAdapter.tsx", import.meta.url),
    ).text()
    const devices = await Bun.file(
      new URL("../../src/features/account/ui/AccountDevicesManagement.tsx", import.meta.url),
    ).text()

    flush()
    expect(devices).toContain("<AccountTileGrid>")
    expect(devices.indexOf("<AccountSessionsSection")).toBeLessThan(devices.indexOf("<AccountRefreshTokensSection"))
    expect(devices.indexOf("<AccountRefreshTokensSection")).toBeLessThan(
      devices.indexOf("<AccountSecurityHistorySection"),
    )
    expect(source).toContain(
      '<AccountSecurityProductionAdapter realmId={props.realmId} screen="devices" state={state.devices} />',
    )
    expect(source).toContain('<AccountAccessProductionAdapter screen="consents" />')

    const workspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspace.tsx", import.meta.url),
    ).text()
    flush()
    expect(workspace).toContain('messageTranslate("account.workspace.devicesTitle")')
  })

  test("keeps sessions and activity as independent sibling tiles in both workspace adapters", async () => {
    const activity = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityHistorySection.tsx", import.meta.url),
    ).text()
    const sessions = await Bun.file(
      new URL("../../src/features/account/ui/AccountSessionsSection.tsx", import.meta.url),
    ).text()

    flush()
    expect(activity.match(/<AccountPanel/g)).toHaveLength(1)
    expect(sessions.match(/<AccountPanel/g)).toHaveLength(1)
    for (const adapter of ["AccountWorkspaceDemoAdapter", "AccountWorkspaceProductionAdapter"]) {
      const source = await Bun.file(new URL(`../../src/features/account/ui/${adapter}.tsx`, import.meta.url)).text()
      expect(source).toContain('screen="devices"')
    }
  })

  test("routes every account destructive action through the styled confirmation state", async () => {
    const stateSources = await Promise.all(
      ["accountPageStateCreate", "accountSecurityProductionStateCreate", "accountAccessProductionStateCreate"].map(
        (name) => Bun.file(new URL(`../../src/features/account/ui/${name}.ts`, import.meta.url)).text(),
      ),
    )
    for (const source of stateSources) {
      expect(source).toContain("confirmStateCreate()")
      expect(source).not.toContain("window.confirm")
    }

    // Revocations and removals name their specific accept label; the rest use the generic confirmation text.
    expect(stateSources[0]).toContain('acceptLabel: messageTranslate("account.profile.pictureRemove")')
    expect(stateSources[0]).toContain('acceptLabel: messageTranslate("account.profile.emailRemove")')
    expect(stateSources[0]).toContain('confirmation.confirm(messageTranslate("account.profile.phoneChange"))')
    expect(stateSources[0]).toContain('confirmation.confirm(messageTranslate("account.delete.warning"))')
    expect(stateSources[1]).toContain('acceptLabel: messageTranslate("account.passkeys.remove")')
    expect(stateSources[1]).toContain('acceptLabel: messageTranslate("account.factors.removeTotp")')
    expect(stateSources[1]).toContain('message: messageTranslate("account.identities.unlinkConfirm")')
    expect(stateSources[1]).toContain('acceptLabel: messageTranslate("account.sessions.revoke")')
    expect(stateSources[1]).toContain('message: messageTranslate("account.refreshTokens.revokeConfirm")')
    expect(stateSources[1]).toContain('message: messageTranslate("account.refreshTokens.revokeAllConfirm")')
    expect(stateSources[2]).toContain('message: messageTranslate("account.access.consentRevokeConfirm"')
  })

  test("keeps sessions, applications and activity as readable tiles with their management areas", async () => {
    const historySource = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityHistorySection.tsx", import.meta.url),
    ).text()
    flush()
    expect(historySource).toContain('title={messageTranslate("shell.nav.securityHistory")}')
    expect(historySource).toContain("<AccountPanel")
    expect(historySource).toContain("onClick={props.state.securityHistoryLoadMore}")
    expect(historySource).toContain("account.securityHistory.description")
    expect(historySource).toContain("data-security-history-list")
    expect(historySource).not.toContain("ProductionStatePanel")

    const sessionsSource = await Bun.file(
      new URL("../../src/features/account/ui/AccountSessionsSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(sessionsSource).toContain('title={messageTranslate("shell.nav.sessionsDevices")}')
    expect(sessionsSource).toContain("<AccountPanel")
    expect(sessionsSource).toContain("onClick={() => void props.state.sessionRevoke(session.id)}")
    expect(sessionsSource).not.toContain("ProductionStatePanel")

    const refreshTokensSource = await Bun.file(
      new URL("../../src/features/account/ui/AccountRefreshTokensSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(refreshTokensSource).toContain("onClick={() => void props.state.refreshTokensRevokeAll()}")
    expect(refreshTokensSource).toContain("onClick={() => void props.state.refreshTokenRevoke(token.familyId)}")
    expect(refreshTokensSource).toContain('title={messageTranslate("shell.nav.applications")}')
    expect(refreshTokensSource).not.toContain("ProductionStatePanel")

    const catalog = await Bun.file(new URL("../../src/ui/i18n/model/englishCatalog.ts", import.meta.url)).text()
    flush()
    expect(catalog).toContain('"shell.nav.securityHistory": "Recent security activity"')
    expect(catalog).not.toContain("Review recent security activity for this account")
  })

  test("renders effective access as outlined groups with responsive divided rows", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountEffectiveAccessView.tsx", import.meta.url),
    ).text()

    // Organizations use one fieldset-like outline; access sources are divided rows rather than nested cards.
    flush()
    expect(source).toContain('<fieldset class="min-w-0 rounded-panel border border-line')
    expect(source).toContain("<legend")
    expect(source).toContain("divide-y divide-line-subtle")
    expect(source).toContain("md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")
    expect(source).not.toContain("AuthenticatedSection")

    // Permissions live inside a disclosure whose summary names its access source.
    expect(source).toContain("<AccountDisclosure")
    expect(source).toContain('messageTranslate("account.access.permissionsToggle", {')
    expect(source).toContain("source: source(),")
    expect(source).toContain('messageTranslate("account.access.effectivePermissions"')

    const disclosure = await Bun.file(
      new URL("../../src/features/account/ui/AccountDisclosure.tsx", import.meta.url),
    ).text()

    // A native details/summary pair is collapsed by default and keyboard-operable without script.
    // Cards may opt into an initially expanded state through the controlled `open` prop.
    flush()
    expect(disclosure).toContain("<details")
    expect(disclosure).toContain("<summary")
    expect(disclosure).toContain("open={props.open}")
    expect(disclosure).not.toContain("<details open")
    expect(disclosure).toContain("focus-visible:ring-2")
  })

  test("keeps deletion as a red danger tile whose action opens a labelled dialog with a guarded submit", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountDeleteView.tsx", import.meta.url),
    ).text()
    const state = await Bun.file(
      new URL("../../src/features/account/ui/accountDeleteViewStateCreate.ts", import.meta.url),
    ).text()

    flush()
    expect(source).toContain("<AccountPanel")
    expect(source).toContain("icon={mdiAccountRemoveOutline}")
    expect(source).toContain('tone="danger"')
    expect(source).toContain('label={messageTranslate("account.tile.deleteAccount")}')
    expect(source).toContain("onClick={() => props.onDialogOpenChange(true)}")
    expect(source).not.toContain("<AccountDisclosure")
    expect(source).toContain("<AuthenticatedDialog")
    expect(source).toContain('title={messageTranslate("account.delete.title")}')
    expect(source).toContain("open={props.dialogOpen}")
    expect(source).toContain("onOpenChange={props.onDialogOpenChange}")
    expect(source.indexOf("<AuthenticatedDialog")).toBeLessThan(source.indexOf("onSubmit={props.onDelete}"))
    expect(source).toContain('messageTranslate("account.delete.confirmLabel"')
    expect(source).toContain('id="account-delete-confirmation"')
    expect(source).toContain('messageTranslate("account.delete.submit")')
    expect(source).toContain('variant="filledRed"')
    // The submit stays disabled until the typed text equals the email, the same rule the submit handler enforces.
    expect(source).toContain("disabled={props.pending || !state.confirmationMatches()}")
    expect(state).toContain("props.confirmation === props.email")
  })

  test("uses shared overview headings and one action per summary tile", async () => {
    const workspace = await Bun.file(
      new URL("../../src/features/account/ui/AccountWorkspace.tsx", import.meta.url),
    ).text()
    const organizations = await Bun.file(
      new URL("../../src/features/account/ui/AccountOrganizationAccessView.tsx", import.meta.url),
    ).text()
    const history = await Bun.file(
      new URL("../../src/features/account/ui/AccountSecurityHistorySection.tsx", import.meta.url),
    ).text()
    const exportCard = await Bun.file(
      new URL("../../src/features/account/ui/AccountExportCard.tsx", import.meta.url),
    ).text()

    flush()
    expect(workspace).toContain('title={messageTranslate("account.workspace.devicesTitle")}')
    expect(workspace).not.toContain('description={messageTranslate("account.workspace.dangerDescription")}')
    expect(organizations).toContain('title={messageTranslate("shell.nav.organizations")}')
    expect(organizations).toContain("facts={state.organizationFacts()}")
    expect(history).toContain("onClick={props.state.securityHistoryLoadMore}")
    expect(history).toContain("AccountSecurityHistoryPreview")
    expect(exportCard).toContain(
      'label={messageTranslate(props.exportPending ? "account.export.downloading" : "account.export.download")}',
    )

    // Direct actions: Download export, Generate new codes and Change password; the password action is the
    // existing dialog trigger.
    const recovery = await Bun.file(
      new URL("../../src/features/account/ui/AccountRecoveryCodesSection.tsx", import.meta.url),
    ).text()
    flush()
    expect(recovery).toContain('variant="outline"')
    expect(recovery).toContain('triggerLabel={messageTranslate("account.recovery.generate")}')
  })

  test("points invitation organization inspection to account access", async () => {
    const source = await Bun.file(
      new URL("../../src/features/account/ui/AccountAccessProductionAdapter.tsx", import.meta.url),
    ).text()

    flush()
    expect(source).toContain('organizationsHref="/account#access"')
  })

  test("omits the global header organization switcher and realm caption on the account shell", () => {
    createRoot((dispose) => {
      const accountRootState = productionAuthenticatedShellStateCreate(
        () => "account",
        () => "shell.nav.account",
      )
      expect(accountRootState.organizationSwitchable()).toBe(false)
      expect(accountRootState.realmLabel()).toBe("")

      dispose()
    })
  })

  test("retains global header organization switcher with realm caption on non-account routes", () => {
    createRoot((dispose) => {
      const adminState = productionAuthenticatedShellStateCreate(
        () => "admin",
        () => "admin.navigation.label",
      )
      expect(adminState.organizationSwitchable()).toBe(true)
      expect(adminState.realmLabel()).toBe("Customer identity")

      dispose()
    })
  })

  test("renders organization branding images with initials fallback and no Authworks brand chrome", async () => {
    const switcher = await Bun.file(
      new URL("../../src/ui/production/ProductionOrganizationSwitcher.tsx", import.meta.url),
    ).text()
    flush()
    expect(switcher).toContain("<ProductionOrganizationTile")
    expect(switcher).toContain("state.activeImageUrl()")
    expect(switcher).toContain("state.imageUrl(organization.id)")

    const tile = await Bun.file(
      new URL("../../src/ui/production/ProductionOrganizationTile.tsx", import.meta.url),
    ).text()
    flush()
    expect(tile).toContain("<img")
    expect(tile).toContain("onError={fallback.onError}")
    expect(tile).toContain("authenticatedInitialsGet(props.label)")

    const shell = await Bun.file(
      new URL("../../src/ui/production/ProductionAuthenticatedShell.tsx", import.meta.url),
    ).text()
    flush()
    expect(shell).not.toContain("AuthenticatedBrandMark")
    expect(shell).not.toContain('messageTranslate("app.name")')
    expect(shell).toContain("state.activeOrganization()")
    expect(shell).toContain("<ProductionOrganizationTile")
  })
})

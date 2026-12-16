import { mdiArrowLeft } from "@adaptive-ds/mdi/mdiArrowLeft.js"
import { mdiAccountMultipleOutline } from "@adaptive-ds/mdi/mdiAccountMultipleOutline.js"
import { mdiAccountStarOutline } from "@adaptive-ds/mdi/mdiAccountStarOutline.js"
import { mdiAccountSwitchOutline } from "@adaptive-ds/mdi/mdiAccountSwitchOutline.js"
import { mdiApplicationOutline } from "@adaptive-ds/mdi/mdiApplicationOutline.js"
import { mdiCheckDecagramOutline } from "@adaptive-ds/mdi/mdiCheckDecagramOutline.js"
import { mdiClipboardTextOutline } from "@adaptive-ds/mdi/mdiClipboardTextOutline.js"
import { mdiCogOutline } from "@adaptive-ds/mdi/mdiCogOutline.js"
import { mdiFileDocumentOutline } from "@adaptive-ds/mdi/mdiFileDocumentOutline.js"
import { mdiKeyChain } from "@adaptive-ds/mdi/mdiKeyChain.js"
import { mdiMonitorCellphone } from "@adaptive-ds/mdi/mdiMonitorCellphone.js"
import { mdiOfficeBuildingOutline } from "@adaptive-ds/mdi/mdiOfficeBuildingOutline.js"
import { mdiOpenid } from "@adaptive-ds/mdi/mdiOpenid.js"
import { mdiShieldCrownOutline } from "@adaptive-ds/mdi/mdiShieldCrownOutline.js"
import { mdiTuneVariant } from "@adaptive-ds/mdi/mdiTuneVariant.js"
import { mdiWhatsapp } from "@adaptive-ds/mdi/mdiWhatsapp.js"
import { useLocation, useNavigate } from "@solidjs/router"
import * as v from "valibot"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { authenticatedShellStateCreate } from "../../../ui/authenticated/authenticatedShellStateCreate.js"
import type { AuthenticatedSidebarSection } from "../../../ui/authenticated/authenticatedSidebarSection.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionContextOption } from "../../../ui/production/productionContextOption.js"
import { productionNavigationActiveHrefSelect } from "../../../ui/production/productionNavigationActiveHrefSelect.js"
import { productionNavigationItemActive } from "../../../ui/production/productionNavigationItemActive.js"
import { productionShellAccessPermits } from "../../../ui/production/productionShellAccessPermits.js"
import { productionShellAccessResolve } from "../../../ui/production/productionShellAccessResolve.js"
import { demoAdminOrganizations } from "../../demo/demoAdminOrganizations.js"
import { adminActivityDemoAccessPermits } from "./adminActivityDemoAccessPermits.js"

const demoAccessSchema = v.optional(v.picklist(["owner", "admin", "realm-admin"]), "realm-admin")

export type AdminDemoAccess = v.InferOutput<typeof demoAccessSchema>

/** Validated demo `?as=` role: owner/admin drive organization-admin visibility, realm-admin sees all. */
export function adminDemoAccessSelect(search: string): AdminDemoAccess {
  const parsed = v.safeParse(demoAccessSchema, new URLSearchParams(search).get("as"))
  return parsed.success ? parsed.output : "realm-admin"
}

export type AdminDemoNavItem = {
  readonly href: string
  readonly icon: string
  readonly label: string
  readonly access: "organization-admin" | "realm-admin"
}

export type AdminDemoNavGroup = {
  readonly collapsible?: boolean
  readonly icon?: string
  readonly label: string | null
  readonly access?: "organization-admin" | "realm-admin"
  readonly items: readonly AdminDemoNavItem[]
}

/**
 * Demo navigation mirroring the production administration shell: organization items
 * and realm items in always-expanded groups. Visibility follows `?as=`.
 */
const demoNavigationGroups: readonly AdminDemoNavGroup[] = [
  {
    label: "Organization",
    items: [
      { access: "organization-admin", href: "/demo/admin/users", icon: mdiAccountMultipleOutline, label: "Users" },
      { access: "organization-admin", href: "/demo/admin/roles", icon: mdiAccountStarOutline, label: "Roles" },
      {
        access: "organization-admin",
        href: "/demo/admin/projects",
        icon: mdiApplicationOutline,
        label: "Projects",
      },
      {
        access: "organization-admin",
        href: "/demo/admin/configuration/general",
        icon: mdiCogOutline,
        label: "Configuration",
      },
      {
        access: "organization-admin",
        href: "/demo/admin/impersonation",
        icon: mdiAccountSwitchOutline,
        label: "Impersonation",
      },
      { access: "organization-admin", href: "/demo/admin/activity", icon: mdiClipboardTextOutline, label: "Activity" },
    ],
  },
  {
    access: "realm-admin",
    label: "Realm",
    items: [
      { access: "realm-admin", href: "/demo/admin/realm", icon: mdiCogOutline, label: "Overview and settings" },
      {
        access: "realm-admin",
        href: "/demo/admin/realm/administrators",
        icon: mdiShieldCrownOutline,
        label: "Administrators",
      },
      {
        access: "realm-admin",
        href: "/demo/admin/organizations",
        icon: mdiOfficeBuildingOutline,
        label: "Organizations",
      },
      { access: "realm-admin", href: "/demo/admin/login-policy", icon: mdiTuneVariant, label: "Login and identity" },
    ],
  },
  {
    access: "realm-admin",
    label: "OIDC",
    items: [
      { access: "realm-admin", href: "/demo/admin/oidc-clients", icon: mdiOpenid, label: "OIDC clients" },
      { access: "realm-admin", href: "/demo/admin/signing-keys", icon: mdiKeyChain, label: "Signing keys" },
      {
        access: "realm-admin",
        href: "/demo/admin/oidc-consents",
        icon: mdiCheckDecagramOutline,
        label: "Application consents",
      },
      {
        access: "realm-admin",
        href: "/demo/admin/protocol-documents",
        icon: mdiFileDocumentOutline,
        label: "Protocol documents",
      },
    ],
  },
  {
    access: "realm-admin",
    label: "Security & audit",
    items: [
      { access: "realm-admin", href: "/demo/admin/sessions", icon: mdiMonitorCellphone, label: "Sessions" },
      { access: "realm-admin", href: "/demo/admin/events", icon: mdiClipboardTextOutline, label: "Events" },
      { access: "realm-admin", href: "/demo/admin/whatsapp", icon: mdiWhatsapp, label: "WhatsApp" },
    ],
  },
]

const demoOrganizationHomeHref = "/demo/admin/users"
const demoRealmHomeHref = "/demo/admin/realm"

/** Fixture organizations offered by the demo scope selector (same shape as the production session options). */
const demoOrganizationOptions: readonly ProductionContextOption[] = demoAdminOrganizations.map((organization) => ({
  id: organization.id,
  label: organization.name,
  slug: organization.slug,
}))

const demoRealmHrefs = demoNavigationGroups
  .filter((group) => group.access === "realm-admin")
  .flatMap((group) => group.items.map((item) => item.href))

/** Realm destinations (everything outside the organization group) belong to the realm scope. */
const demoRealmPath = (pathname: string): boolean =>
  demoRealmHrefs.some((href) => productionNavigationItemActive(href, pathname))

const demoShellAccessResolve = (access: AdminDemoAccess) =>
  productionShellAccessResolve({
    capabilities: { realmAdministrator: access === "realm-admin", realmRead: access === "realm-admin" },
    organizationRoles: access === "owner" ? ["owner"] : access === "admin" ? ["admin"] : [],
    subjectType: "user",
  })

const demoNavLabelTranslate = (label: string): string => {
  switch (label) {
    case "Activity":
      return messageTranslate("shell.nav.activity")
    case "Users":
      return messageTranslate("shell.nav.users")
    case "Roles":
      return messageTranslate("shell.nav.roles")
    case "Projects":
      return messageTranslate("shell.nav.projects")
    case "Impersonation":
      return messageTranslate("shell.nav.impersonation")
    case "Configuration":
      return messageTranslate("shell.nav.configuration")
    case "Overview and settings":
      return messageTranslate("shell.nav.realmOverviewSettings")
    case "Administrators":
      return messageTranslate("shell.nav.realmAdministrators")
    case "Organizations":
      return messageTranslate("shell.nav.organizations")
    case "Login and identity":
      return messageTranslate("shell.nav.loginPolicy")
    case "OIDC clients":
      return messageTranslate("shell.nav.oidcClients")
    case "Signing keys":
      return messageTranslate("shell.nav.signingKeys")
    case "Application consents":
      return messageTranslate("shell.nav.applicationConsents")
    case "Protocol documents":
      return messageTranslate("shell.nav.protocolDocuments")
    case "Sessions":
      return messageTranslate("shell.nav.sessions")
    case "Events":
      return messageTranslate("shell.nav.auditEvents")
    case "WhatsApp":
      return messageTranslate("shell.nav.whatsapp")
    default:
      return label
  }
}

export function adminDemoAppStateCreate() {
  const location = useLocation()
  const navigate = useNavigate()
  const shell = authenticatedShellStateCreate()
  const access = () => adminDemoAccessSelect(location.search)
  const shellAccess = () => demoShellAccessResolve(access())
  const organizationId = createSignalObject<string>(demoOrganizationOptions[0]?.id ?? "")
  const canAccessRealm = () => access() === "realm-admin"
  const accessSearch = () => (access() === "realm-admin" ? "" : `?as=${access()}`)

  /** The scope follows the URL (like production); organization is the default for non-realm paths. */
  const scope = (): "organization" | "realm" =>
    canAccessRealm() && demoRealmPath(location.pathname) ? "realm" : "organization"

  const translatedGroups = (): AdminDemoNavGroup[] =>
    (adminActivityDemoAccessPermits(location.search) ? demoNavigationGroups : [])
      .filter((group) => (group.access === "realm-admin") === (scope() === "realm"))
      .map((group) => ({
        ...group,
        items: group.items
          .filter((item) => productionShellAccessPermits(item.access, shellAccess()))
          .map((item) => ({ ...item, label: demoNavLabelTranslate(item.label) })),
      }))
      .filter((group) => group.items.length > 0)
      .filter((group) => group.access === undefined || productionShellAccessPermits(group.access, shellAccess()))

  const activeHref = () =>
    productionNavigationActiveHrefSelect(
      translatedGroups().flatMap((group) => group.items.map((item) => item.href)),
      location.pathname,
    )

  const groupLabel = (group: AdminDemoNavGroup) =>
    group.label === "OIDC"
      ? messageTranslate("shell.nav.oidcGroup")
      : group.label === "Security & audit"
        ? messageTranslate("shell.nav.securityAuditGroup")
        : group.label === "Realm"
          ? messageTranslate("shell.nav.realmGroup")
          : group.label === "Organization"
            ? messageTranslate("shell.nav.organizationSwitcher")
            : (group.label ?? "")

  /** Sidebar sections: the way back to the demo hub, then the visible destinations with `?as=` preserved. */
  const sections = (): readonly AuthenticatedSidebarSection[] => [
    {
      items: [{ current: false, href: "/demo", icon: mdiArrowLeft, label: messageTranslate("demo.nav.label") }],
      key: "demo-hub",
    },
    ...translatedGroups().map((group, index) => ({
      items: group.items.map((item) => ({
        current: activeHref() === item.href,
        href: access() === "realm-admin" ? item.href : `${item.href}?as=${access()}`,
        icon: item.icon,
        label: item.label,
      })),
      key: `demo-${index}`,
      label: groupLabel(group),
    })),
  ]

  return {
    access,
    canAccessRealm,
    destinationSelect: shell.navigationClose,
    groupLabel,
    organizationId: organizationId.get,
    organizationSelect: (nextOrganizationId: string) => {
      organizationId.set(nextOrganizationId)
      if (scope() === "realm") navigate(`${demoOrganizationHomeHref}${accessSearch()}`)
    },
    organizations: demoOrganizationOptions,
    realmLabel: () => messageTranslate("demo.admin.realmFixtureName"),
    realmSelect: () => {
      if (!canAccessRealm() || scope() === "realm") return
      navigate(demoRealmHomeHref)
    },
    scope,
    scopeLabel: () =>
      scope() === "realm"
        ? messageTranslate("demo.admin.realmFixtureName")
        : (demoOrganizationOptions.find((option) => option.id === organizationId.get())?.label ?? ""),
    /** Only the most specific destination is highlighted, so `/realm/administrators` does not also light up `/realm`. */
    isActive: (href: string) => activeHref() === href,
    navigationGroups: translatedGroups,
    sections,
    shell,
  }
}

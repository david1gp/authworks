import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { productionRouteContractMap } from "./productionRouteContractMap.js"

const viewSourceByScreenKey: Readonly<Record<string, string>> = {
  activity: "../../features/admin/ui/AdminActivityView.tsx",
  "audit-events": "../../features/admin/ui/AdminEventListView.tsx",
  configuration: "../../features/organizations/ui/OrganizationConfigurationShellView.tsx",
  "login-policy": "../../features/organizations/ui/OrganizationAdminLoginPolicyView.tsx",
  "machine-credentials": "../../features/machineUsers/ui/MachineAdminCredentialsView.tsx",
  "machine-user-detail": "../../features/machineUsers/ui/MachineAdminDetailView.tsx",
  "oidc-client-detail": "../../features/oidc/ui/OidcAdminClientDetailView.tsx",
  "oidc-clients": "../../features/oidc/ui/OidcAdminClientListView.tsx",
  "oidc-consents": "../../features/oidc/ui/OidcAdminConsentsView.tsx",
  "organization-detail": "../../features/organizations/ui/OrganizationAdminDetailView.tsx",
  organizations: "../../features/organizations/ui/OrganizationAdminListView.tsx",
  "project-detail": "../../features/projects/ui/ProjectDetailView.tsx",
  projects: "../../features/projects/ui/ProjectAdminListView.tsx",
  "protocol-documents": "../../features/oidc/ui/OidcAdminProtocolDocumentsView.tsx",
  realm: "../../features/admin/ui/AdminRealmView.tsx",
  "realm-administrators": "../../features/directory/ui/DirectoryRealmAdministratorsView.tsx",
  roles: "../../features/directory/ui/DirectoryRolesView.tsx",
  sessions: "../../features/admin/ui/AdminSessionListView.tsx",
  "signing-keys": "../../features/oidc/ui/OidcAdminSigningKeysView.tsx",
  impersonation: "../../features/impersonation/ui/ImpersonationAdminView.tsx",
  "user-detail": "../../features/directory/ui/DirectoryUserProfileView.tsx",
  users: "../../features/directory/ui/DirectoryAdminUsersView.tsx",
  whatsapp: "../../features/admin/ui/AdminWhatsappView.tsx",
}

/** The hosted sign-in screen renders inside the focus shell, which has its own title. */
const focusShellScreenKeys = new Set(["sign-in"])

test("admin screens own their page header exactly when their view renders one", () => {
  const screens = productionRouteContractMap.admin.screens as readonly {
    readonly key: string
    readonly ownsPageHeader?: true
  }[]
  const missing: string[] = []
  for (const screen of screens) {
    if (focusShellScreenKeys.has(screen.key)) continue
    const viewPath = viewSourceByScreenKey[screen.key]
    if (viewPath === undefined) {
      missing.push(screen.key)
      continue
    }
    const source = readFileSync(new URL(viewPath, import.meta.url), "utf8")
    const viewRendersHeader = source.includes("<AuthenticatedPageHeader")
    expect({ key: screen.key, ownsPageHeader: screen.ownsPageHeader === true }).toEqual({
      key: screen.key,
      ownsPageHeader: viewRendersHeader,
    })
  }
  expect(missing).toEqual([])
})

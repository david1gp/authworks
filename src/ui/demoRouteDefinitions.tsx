import { AccountDemoApp } from "../features/account/ui/AccountDemoApp.js"
import { AdminActivityDemoAdapter } from "../features/admin/ui/AdminActivityDemoAdapter.js"
import { AdminDemoAdapter } from "../features/admin/ui/AdminDemoAdapter.js"
import { AdminDemoApp } from "../features/admin/ui/AdminDemoApp.js"
import { AdminDemoPlaceholder } from "../features/admin/ui/AdminDemoPlaceholder.js"
import { DirectoryAdminDemoAdapter } from "../features/directory/ui/DirectoryAdminDemoAdapter.js"
import { EmailDemoApp } from "../features/email/ui/EmailDemoApp.js"
import { ImpersonationAdminDemoAdapter } from "../features/impersonation/ui/ImpersonationAdminDemoAdapter.js"
import { LoginDemoApp } from "../features/login/ui/LoginDemoApp.js"
import { MachineAdminDemoRoute } from "../features/machineUsers/ui/MachineAdminDemoRoute.js"
import { OidcAdminDemoRoute } from "../features/oidc/ui/OidcAdminDemoRoute.js"
import { OidcConsentDemoAdapter } from "../features/oidc/ui/OidcConsentDemoAdapter.js"
import { OrganizationAdminDemoAdapter } from "../features/organizations/ui/OrganizationAdminDemoAdapter.js"
import { OrganizationConfigurationDemoAdapter } from "../features/organizations/ui/OrganizationConfigurationDemoAdapter.js"
import { ProjectAdminDemoRoute } from "../features/projects/ui/ProjectAdminDemoRoute.js"
import { AuthenticatedUiKitDemo } from "./authenticated/demo/AuthenticatedUiKitDemo.js"
import { demoHubLazy } from "./demoHubLazy.js"

// Mounted as a lazy subtree under the "/demo" prefix in UiRouter, so every path here is relative to "/demo".
export const demoRouteDefinitions = [
  { path: "", component: demoHubLazy },
  { path: "/login", component: LoginDemoApp },
  { path: "/login/*loginPath", component: LoginDemoApp },
  { path: "/account", component: AccountDemoApp },
  { path: "/account/*accountPath", component: AccountDemoApp },
  { path: "/invitations", component: AccountDemoApp },
  { path: "/invitations/*invitationPath", component: AccountDemoApp },
  { path: "/consent", component: OidcConsentDemoAdapter },
  { path: "/emails", component: EmailDemoApp },
  { path: "/emails/*emailPath", component: EmailDemoApp },
  {
    path: "/admin",
    component: AdminDemoApp,
    children: [
      { path: "/activity", component: AdminActivityDemoAdapter },
      { path: "/sign-in", component: () => <AdminDemoAdapter screen="sign-in" /> },
      { path: "/realm", component: () => <AdminDemoAdapter screen="realm" /> },
      { path: "/realm/administrators", component: () => <DirectoryAdminDemoAdapter screen="realm-administrators" /> },
      { path: "/organizations", component: () => <OrganizationAdminDemoAdapter screen="organizations" /> },
      {
        path: "/organizations/:organizationId",
        component: () => <OrganizationAdminDemoAdapter screen="organization-detail" />,
      },
      { path: "/configuration/:section", component: OrganizationConfigurationDemoAdapter },
      { path: "/login-policy", component: () => <OrganizationAdminDemoAdapter screen="login-policy" /> },
      { path: "/users", component: () => <DirectoryAdminDemoAdapter screen="users" /> },
      { path: "/users/:userId", component: () => <DirectoryAdminDemoAdapter screen="user-detail" /> },
      { path: "/roles", component: () => <DirectoryAdminDemoAdapter screen="roles" /> },
      { path: "/impersonation", component: ImpersonationAdminDemoAdapter },
      { path: "/projects", component: () => <ProjectAdminDemoRoute screen="projects" /> },
      { path: "/projects/:projectId", component: () => <ProjectAdminDemoRoute screen="project-detail" /> },
      { path: "/oidc-clients", component: () => <OidcAdminDemoRoute screen="oidc-clients" /> },
      { path: "/oidc-clients/:clientId", component: () => <OidcAdminDemoRoute screen="oidc-client-detail" /> },
      { path: "/signing-keys", component: () => <OidcAdminDemoRoute screen="signing-keys" /> },
      { path: "/oidc-consents", component: () => <OidcAdminDemoRoute screen="oidc-consents" /> },
      { path: "/protocol-documents", component: () => <OidcAdminDemoRoute screen="protocol-documents" /> },
      {
        path: "/machine-users/:machineUserId",
        component: () => <MachineAdminDemoRoute screen="machine-user-detail" />,
      },
      { path: "/machine-credentials", component: () => <MachineAdminDemoRoute screen="machine-credentials" /> },
      { path: "/sessions", component: () => <AdminDemoAdapter screen="sessions" /> },
      { path: "/events", component: () => <AdminDemoAdapter screen="audit-events" /> },
      { path: "/whatsapp", component: () => <AdminDemoAdapter screen="whatsapp" /> },
      { path: "/ui-kit", component: AuthenticatedUiKitDemo },
      { path: "/*adminPath", component: AdminDemoPlaceholder },
    ],
  },
]

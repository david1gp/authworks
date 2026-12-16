import { directoryOrganizationUserListResponseSchema } from "../../src/features/directory/public/directoryUserListSchema.js"
import { machineCredentialIssueResponseSchema } from "../../src/features/machineUsers/public/machineCredentialIssueResponseSchema.js"
import { machineCredentialListResponseSchema } from "../../src/features/machineUsers/public/machineCredentialListResponseSchema.js"
import { machineCredentialRevokeResponseSchema } from "../../src/features/machineUsers/public/machineCredentialRevokeResponseSchema.js"
import { machineUserCreateResponseSchema } from "../../src/features/machineUsers/public/machineUserCreateResponseSchema.js"
import { machineUserListResponseSchema } from "../../src/features/machineUsers/public/machineUserListResponseSchema.js"
import { machineUserResponseSchema } from "../../src/features/machineUsers/public/machineUserResponseSchema.js"
import { machineUserSecretRotateResponseSchema } from "../../src/features/machineUsers/public/machineUserSecretRotateResponseSchema.js"
import { organizationMeListResponseSchema } from "../../src/features/organizations/public/organizationMeListResponseSchema.js"
import { sessionCsrfResponseSchema } from "../../src/features/sessions/public/sessionCsrfResponseSchema.js"
import { sessionResponseSchema } from "../../src/features/sessions/public/sessionResponseSchema.js"
import { userCurrentResponseSchema } from "../../src/features/users/public/userCurrentResponseSchema.js"
import { httpErrorResponseSchema } from "../../src/platform/http/httpErrorResponseSchema.js"

const realmId = "018f0000-0000-7000-8000-000000000001"
const organizationId = "018f0000-0000-7000-8000-000000000002"
const organizationName = "Northwind Labs"
const organizationSlug = "northwind-labs"
const adminUserId = "01900000-0000-7000-8000-0000000000b1"
const machineUserId = "018f0000-0000-7000-8000-000000000071"
const credentialId = "018f0000-0000-7000-8000-000000000081"

const organization = {
  createdAt: 1,
  id: organizationId,
  name: organizationName,
  realmId,
  slug: organizationSlug,
  status: "active",
  updatedAt: 1,
}

const machineUser = {
  createdAt: 1,
  displayName: "Billing Sync Service",
  id: machineUserId,
  realmId,
  scopes: ["billing.read", "billing.write"],
  status: "active",
  updatedAt: 1,
  userName: "billing-sync",
}
const credential = {
  createdAt: 1,
  id: credentialId,
  kind: "personal_access_token",
  machineUserId,
  name: "Deployment pipeline token",
  realmId,
  scopes: ["billing.read"],
}

export function machineAdminFixtures() {
  return {
    directory: {
      name: "machineAdmin.directory",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/organizations/:organizationId/users",
      responseSchema: directoryOrganizationUserListResponseSchema,
      body: { items: [] },
    },
    session: {
      name: "machineAdmin.session",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/sessions/current",
      responseSchema: sessionResponseSchema,
      body: {
        session: {
          assurance: "authenticated",
          authenticationMethod: "password",
          createdAt: 1,
          current: true,
          device: {},
          expiresAt: 1_700_000_900_000,
          id: "01900000-0000-7000-8000-0000000000a1",
          lastUsedAt: 1_700_000_050_000,
          organizationId,
          realmId,
          revokedAt: null,
          subjectId: adminUserId,
          subjectType: "user",
          userId: adminUserId,
        },
      },
    },
    organizations: {
      name: "machineAdmin.organizations",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/me/organizations",
      responseSchema: organizationMeListResponseSchema,
      body: {
        items: [
          {
            membership: {
              createdAt: 1,
              id: "018f0000-0000-7000-8000-000000000072",
              organizationId,
              realmId,
              roles: ["owner"],
              updatedAt: 1,
              userId: adminUserId,
            },
            organization,
          },
        ],
      },
    },
    currentUser: {
      name: "machineAdmin.currentUser",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/me",
      responseSchema: userCurrentResponseSchema,
      body: {
        capabilities: { realmAdministrator: false, realmRead: true },
        user: {
          createdAt: 1,
          email: "admin@customer.example",
          emailVerified: true,
          id: adminUserId,
          profile: { displayName: "Customer admin" },
          realmId,
          state: "active",
          updatedAt: 1,
          userName: "customer-admin",
          verificationState: "verified",
        },
      },
    },
    list: {
      name: "machineAdmin.list",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users",
      responseSchema: machineUserListResponseSchema,
      body: { items: [machineUser] },
    },
    empty: {
      name: "machineAdmin.empty",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users",
      responseSchema: machineUserListResponseSchema,
      body: { items: [] },
    },
    csrf: {
      name: "machineAdmin.csrf",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/sessions/csrf",
      responseSchema: sessionCsrfResponseSchema,
      body: { csrfToken: "csrf-e2e" },
    },
    create: {
      name: "machineAdmin.create",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-users",
      responseSchema: machineUserCreateResponseSchema,
      body: {
        clientId: "production-service",
        clientSecret: "p".repeat(43),
        machineUser: { ...machineUser, displayName: "Production Service", userName: "production-service" },
      },
    },
    rotate: {
      name: "machineAdmin.rotate",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/client-secret/rotate",
      responseSchema: machineUserSecretRotateResponseSchema,
      body: { clientId: machineUser.userName, clientSecret: "r".repeat(43), machineUser },
    },
    credentials: {
      name: "machineAdmin.credentials",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/credentials",
      responseSchema: machineCredentialListResponseSchema,
      body: { items: [credential] },
    },
    user: {
      name: "machineAdmin.user",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId",
      responseSchema: machineUserResponseSchema,
      body: { machineUser },
    },
    token: {
      name: "machineAdmin.token",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/personal-access-tokens",
      responseSchema: machineCredentialIssueResponseSchema,
      body: { credential: { ...credential, name: "Pipeline Token" }, secret: "t".repeat(43) },
    },
    key: {
      name: "machineAdmin.key",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/api-keys",
      responseSchema: machineCredentialIssueResponseSchema,
      body: {
        credential: { ...credential, kind: "api_key", name: "Integration Key" },
        secret: "k".repeat(43),
      },
    },
    revoke: {
      name: "machineAdmin.revoke",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-credentials/:credentialId/revoke",
      responseSchema: machineCredentialRevokeResponseSchema,
      body: { credential: { ...credential, revokedAt: 2 } },
    },
    lifecycle: {
      name: "machineAdmin.lifecycle",
      method: "POST" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/lifecycle",
      responseSchema: machineUserResponseSchema,
      body: { machineUser: { ...machineUser, status: "removed" } },
    },
    credentialList: {
      name: "machineAdmin.credentialList",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId/credentials",
      responseSchema: machineCredentialListResponseSchema,
      body: {
        items: [
          credential,
          {
            ...credential,
            id: `${credentialId.slice(0, -1)}2`,
            kind: "client_secret",
            name: "Client secret",
          },
        ],
      },
    },
    listDenied: {
      name: "machineAdmin.listDenied",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users",
      responseSchema: httpErrorResponseSchema,
      body: {
        error: { code: "machine-users.forbidden", message: "Denied.", op: "machineUserList", status: 403 },
      },
    },
    getDenied: {
      name: "machineAdmin.getDenied",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId",
      responseSchema: httpErrorResponseSchema,
      body: {
        error: { code: "machine-users.forbidden", message: "Denied.", op: "machineUserGet", status: 403 },
      },
    },
    assurance: {
      name: "machineAdmin.assurance",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId",
      responseSchema: httpErrorResponseSchema,
      body: {
        error: {
          code: "authorization.insufficient-assurance",
          message: "Step up.",
          op: "machineUserGet",
          status: 403,
        },
      },
    },
    tenant: {
      name: "machineAdmin.tenant",
      method: "GET" as const,
      serverRoute: "/realms/:realmId/machine-users/:machineUserId",
      responseSchema: httpErrorResponseSchema,
      body: {
        error: {
          code: "machine-users.tenant-mismatch",
          message: "Other realm.",
          op: "machineUserGet",
          status: 404,
        },
      },
    },
  }
}

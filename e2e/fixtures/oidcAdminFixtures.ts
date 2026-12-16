import { oidcClientCreateResponseSchema } from "../../src/features/oidc/public/oidcClientCreateResponseSchema.js"
import { oidcClientListResponseSchema } from "../../src/features/oidc/public/oidcClientListResponseSchema.js"
import { oidcClientResponseSchema } from "../../src/features/oidc/public/oidcClientResponseSchema.js"
import { oidcClientSecretRotateResponseSchema } from "../../src/features/oidc/public/oidcClientSecretRotateResponseSchema.js"
import { oidcConsentListResponseSchema } from "../../src/features/oidc/public/oidcConsentListResponseSchema.js"
import { oidcConsentRevokeResponseSchema } from "../../src/features/oidc/public/oidcConsentRevokeResponseSchema.js"
import { oidcDiscoverySchema } from "../../src/features/oidc/public/oidcDiscoverySchema.js"
import { oidcJwksSchema } from "../../src/features/oidc/public/oidcJwksSchema.js"
import { oidcSigningKeyListResponseSchema } from "../../src/features/oidc/public/oidcSigningKeyListResponseSchema.js"
import { oidcSigningKeyResponseSchema } from "../../src/features/oidc/public/oidcSigningKeyResponseSchema.js"
import { projectListResponseSchema } from "../../src/features/projects/public/projectListResponseSchema.js"
import { sessionCsrfResponseSchema } from "../../src/features/sessions/public/sessionCsrfResponseSchema.js"
import { userListResponseSchema } from "../../src/features/users/public/userListResponseSchema.js"
import { httpErrorResponseSchema } from "../../src/platform/http/httpErrorResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "018f0000-0000-7000-8000-000000000001"
const clientId = "018f0000-0000-7000-8000-000000000041"
const userId = "018f0000-0000-7000-8000-000000000021"
const keyId = "018f0000-0000-7000-8000-000000000061"
const client = {
  accessTokenLifetimeSeconds: null,
  accessTokenRoleAssertion: false,
  additionalOrigins: [],
  allowedScopes: ["openid", "profile", "email"],
  clientType: "confidential",
  createdAt: 1,
  devMode: false,
  grantTypes: ["authorization_code", "refresh_token"],
  id: clientId,
  idTokenLifetimeSeconds: null,
  idTokenRoleAssertion: false,
  idTokenUserinfoAssertion: false,
  name: "Acme Web Portal",
  postLogoutRedirectUris: [],
  realmId,
  redirectUris: ["https://portal.acme.example/callback"],
  refreshTokenAbsoluteLifetimeSeconds: null,
  refreshTokenIdleLifetimeSeconds: null,
  requireConsent: true,
  responseTypes: ["code"],
  status: "active",
  trusted: false,
  updatedAt: 1,
}
const signingKey = {
  algorithm: "RS256",
  createdAt: 1,
  expiresAt: 31_536_000_001,
  id: keyId,
  publicJwk: { alg: "RS256", e: "AQAB", kid: keyId, kty: "RSA", n: "modulus", use: "sig" },
  realmId,
  retiredAt: null,
  status: "active",
}
const user = {
  createdAt: 1,
  email: "alex.morgan@northwind.example",
  emailVerified: true,
  id: userId,
  profile: { displayName: "Alex Morgan", firstName: "Alex", lastName: "Morgan" },
  realmId,
  state: "active",
  updatedAt: 1,
  userName: "alex.morgan",
  verificationState: "verified",
}
const base = "/realms/:realmId"
export const oidcAdminFixtures = {
  clients: {
    name: "clients",
    method: "GET",
    serverRoute: `${base}/oidc/clients`,
    body: { items: [client] },
    responseSchema: oidcClientListResponseSchema,
  },
  create: {
    name: "create",
    method: "POST",
    serverRoute: `${base}/oidc/clients`,
    body: { client: { ...client, name: "Production Client" }, clientSecret: "p".repeat(43) },
    responseSchema: oidcClientCreateResponseSchema,
  },
  client: {
    name: "client",
    method: "GET",
    serverRoute: `${base}/oidc/clients/:clientId`,
    body: { client },
    responseSchema: oidcClientResponseSchema,
  },
  rotateSecret: {
    name: "rotateSecret",
    method: "POST",
    serverRoute: `${base}/oidc/clients/:clientId/secret/rotate`,
    body: { client, clientSecret: "r".repeat(43) },
    responseSchema: oidcClientSecretRotateResponseSchema,
  },
  csrf: {
    name: "csrf",
    method: "GET",
    serverRoute: `${base}/sessions/csrf`,
    body: { csrfToken: "csrf-e2e" },
    responseSchema: sessionCsrfResponseSchema,
  },
  signingKeys: {
    name: "signingKeys",
    method: "GET",
    serverRoute: `${base}/oidc/signing-keys`,
    body: { items: [signingKey] },
    responseSchema: oidcSigningKeyListResponseSchema,
  },
  rotateKey: {
    name: "rotateKey",
    method: "POST",
    serverRoute: `${base}/oidc/signing-keys/rotate`,
    body: { signingKey },
    responseSchema: oidcSigningKeyResponseSchema,
  },
  users: {
    name: "users",
    method: "GET",
    serverRoute: `${base}/users`,
    body: { items: [user] },
    responseSchema: userListResponseSchema,
  },
  consents: {
    name: "consents",
    method: "GET",
    serverRoute: `${base}/oidc/consents/:userId`,
    body: { items: [{ clientId, createdAt: 1, realmId, scope: ["openid", "profile"], updatedAt: 1, userId }] },
    responseSchema: oidcConsentListResponseSchema,
  },
  revoke: {
    name: "revoke",
    method: "POST",
    serverRoute: `${base}/oidc/consents/:userId/:clientId/revoke`,
    body: { revoked: true },
    responseSchema: oidcConsentRevokeResponseSchema,
  },
  projects: {
    name: "projects",
    method: "GET",
    serverRoute: `${base}/projects`,
    body: { items: [] },
    responseSchema: projectListResponseSchema,
  },
  jwks: {
    name: "jwks",
    method: "GET",
    serverRoute: "/.well-known/jwks.json",
    body: { keys: [signingKey.publicJwk] },
    responseSchema: oidcJwksSchema,
  },
  discovery: {
    name: "discovery",
    method: "GET",
    serverRoute: "/.well-known/openid-configuration",
    body: {
      authorization_endpoint: "https://auth.example/oauth/v2/authorize",
      claims_supported: ["sub"],
      code_challenge_methods_supported: ["S256"],
      end_session_endpoint: "https://auth.example/oidc/v1/end_session",
      grant_types_supported: ["authorization_code"],
      id_token_signing_alg_values_supported: ["RS256"],
      introspection_endpoint: "https://auth.example/oauth/v2/introspect",
      introspection_endpoint_auth_methods_supported: ["none"],
      issuer: "https://auth.example",
      jwks_uri: "https://auth.example/.well-known/jwks.json",
      response_modes_supported: ["query"],
      response_types_supported: ["code"],
      revocation_endpoint: "https://auth.example/oauth/v2/revoke",
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["openid"],
      subject_types_supported: ["public"],
      token_endpoint: "https://auth.example/oauth/v2/token",
      token_endpoint_auth_methods_supported: ["none"],
      userinfo_endpoint: "https://auth.example/oidc/v1/userinfo",
    },
    responseSchema: oidcDiscoverySchema,
  },
  forbidden: {
    name: "forbidden",
    method: "GET",
    serverRoute: `${base}/oidc/clients`,
    body: { error: { code: "oidc.forbidden", message: "Denied.", op: "oidcClientList", status: 403 } },
    responseSchema: httpErrorResponseSchema,
  },
  assurance: {
    name: "assurance",
    method: "GET",
    serverRoute: `${base}/oidc/clients/:clientId`,
    body: { error: { code: "sessions.assurance-required", message: "Step up.", op: "oidcClientGet", status: 403 } },
    responseSchema: httpErrorResponseSchema,
  },
  tenant: {
    name: "tenant",
    method: "GET",
    serverRoute: `${base}/oidc/clients/:clientId`,
    body: { error: { code: "oidc.tenant-mismatch", message: "Other realm.", op: "oidcClientGet", status: 404 } },
    responseSchema: httpErrorResponseSchema,
  },
} satisfies Record<string, E2eRouteFixture>

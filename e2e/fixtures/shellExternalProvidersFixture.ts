import { externalIdentityProviderListResponseSchema } from "../../src/features/externalIdentities/public/externalIdentityProviderListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellExternalProvidersFixture = {
  name: "shellExternalProvidersFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/external-identity-providers",
  body: { items: [] },
  responseSchema: externalIdentityProviderListResponseSchema,
} as const satisfies E2eRouteFixture

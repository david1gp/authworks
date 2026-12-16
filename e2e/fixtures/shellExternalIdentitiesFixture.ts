import { externalIdentityListResponseSchema } from "../../src/features/externalIdentities/public/externalIdentityListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellExternalIdentitiesFixture = {
  name: "shellExternalIdentitiesFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/external-identities",
  body: { items: [] },
  responseSchema: externalIdentityListResponseSchema,
} as const satisfies E2eRouteFixture

import { oidcConsentListResponseSchema } from "../../src/features/oidc/public/oidcConsentListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellConsentsFixture = {
  name: "shellConsentsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/consents",
  body: { items: [] },
  responseSchema: oidcConsentListResponseSchema,
} as const satisfies E2eRouteFixture

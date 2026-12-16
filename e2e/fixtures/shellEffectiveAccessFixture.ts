import { accountEffectiveAccessListResponseSchema } from "../../src/features/account/public/accountEffectiveAccessListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellEffectiveAccessFixture = {
  name: "shellEffectiveAccessFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/effective-access",
  body: { items: [] },
  responseSchema: accountEffectiveAccessListResponseSchema,
} as const satisfies E2eRouteFixture

import type { AccountEffectiveAccessEntry } from "../../src/features/account/public/accountEffectiveAccessEntrySchema.js"
import { accountEffectiveAccessListResponseSchema } from "../../src/features/account/public/accountEffectiveAccessListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function accountEffectiveAccessListFixtureCreate(
  items: readonly AccountEffectiveAccessEntry[],
): E2eRouteFixture {
  return {
    name: "accountEffectiveAccessListFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/me/effective-access",
    body: { items },
    responseSchema: accountEffectiveAccessListResponseSchema,
  }
}

import { accountSecurityHistoryListResponseSchema } from "../../src/features/account/public/accountSecurityHistoryListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellSecurityHistoryFixture = {
  name: "shellSecurityHistoryFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/security-history",
  body: { items: [] },
  responseSchema: accountSecurityHistoryListResponseSchema,
} as const satisfies E2eRouteFixture

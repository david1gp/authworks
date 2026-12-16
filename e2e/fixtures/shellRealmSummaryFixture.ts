import { realmSummaryResponseSchema } from "../../src/features/realms/public/realmSummaryResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellRealmSummaryFixture = {
  name: "shellRealmSummaryFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/summary",
  body: { organizations: 1, users: 1, realmAdministrators: 1, oidcClients: 0, activeSessions: 1, auditEvents24h: 0 },
  responseSchema: realmSummaryResponseSchema,
} as const satisfies E2eRouteFixture

import { sessionRecentListResponseSchema } from "../../src/features/sessions/public/sessionRecentListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const loginRecentSessionsFixture = {
  name: "loginRecentSessionsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/sessions/recent",
  body: { items: [] },
  responseSchema: sessionRecentListResponseSchema,
} as const satisfies E2eRouteFixture

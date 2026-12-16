import { sessionMeListResponseSchema } from "../../src/features/sessions/public/sessionMeListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellSessionsFixture = {
  name: "shellSessionsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/sessions",
  body: { items: [] },
  responseSchema: sessionMeListResponseSchema,
} as const satisfies E2eRouteFixture

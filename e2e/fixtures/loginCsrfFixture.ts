import { sessionCsrfResponseSchema } from "../../src/features/sessions/public/sessionCsrfResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const loginCsrfFixture = {
  name: "loginCsrfFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/sessions/csrf",
  body: { csrfToken: "csrf-e2e" },
  responseSchema: sessionCsrfResponseSchema,
} as const satisfies E2eRouteFixture

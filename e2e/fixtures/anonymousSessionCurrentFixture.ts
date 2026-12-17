import { httpErrorResponseSchema } from "../../src/platform/http/httpErrorResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

/** Signed-out `GET /realms/:realmId/sessions/current` answer (HTTP 401 with the standard error envelope). */
export const anonymousSessionCurrentFixture = {
  name: "anonymousSessionCurrentFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/sessions/current",
  body: {
    error: {
      code: "sessions.unauthenticated",
      message: "Authentication is required.",
      op: "sessionCurrentGet",
      status: 401,
    },
  },
  responseSchema: httpErrorResponseSchema,
} as const satisfies E2eRouteFixture

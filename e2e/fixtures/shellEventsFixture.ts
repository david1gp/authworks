import { eventListResponseSchema } from "../../src/features/events/public/eventListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellEventsFixture = {
  name: "shellEventsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/events",
  body: { items: [] },
  responseSchema: eventListResponseSchema,
} as const satisfies E2eRouteFixture

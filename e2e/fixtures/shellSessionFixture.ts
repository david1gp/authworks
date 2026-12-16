import { sessionResponseSchema } from "../../src/features/sessions/public/sessionResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellSessionFixture = {
  name: "shellSessionFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/sessions/current",
  body: {
    session: {
      assurance: "authenticated",
      authenticationMethod: "password",
      createdAt: 1_700_000_000_000,
      current: true,
      device: {},
      expiresAt: 1_700_000_900_000,
      id: "01900000-0000-7000-8000-0000000000a1",
      lastUsedAt: 1_700_000_000_000,
      realmId,
      revokedAt: null,
      subjectId: "01900000-0000-7000-8000-0000000000b1",
      subjectType: "user",
      userId: "01900000-0000-7000-8000-0000000000b1",
    },
  },
  responseSchema: sessionResponseSchema,
} as const satisfies E2eRouteFixture

import { sessionResponseSchema } from "../../src/features/sessions/public/sessionResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function adminCurrentSessionFixture({ realmId }: { readonly realmId: string }): E2eRouteFixture {
  return {
    name: "adminCurrentSessionFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/sessions/current",
    body: {
      session: {
        assurance: "authenticated",
        authenticationMethod: "bootstrap_admin",
        createdAt: 1_700_000_000_000,
        current: true,
        device: {},
        expiresAt: 1_700_000_900_000,
        id: "01900000-0000-7000-8000-0000000000a1",
        lastUsedAt: 1_700_000_000_000,
        realmId,
        revokedAt: null,
        subjectId: "01900000-0000-7000-8000-0000000000b1",
        subjectType: "bootstrap_admin",
      },
    },
    responseSchema: sessionResponseSchema,
  }
}

import { passkeyCredentialListResponseSchema } from "../../src/features/passkeys/public/passkeyCredentialListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellPasskeysFixture = {
  name: "shellPasskeysFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/passkeys",
  body: { items: [] },
  responseSchema: passkeyCredentialListResponseSchema,
} as const satisfies E2eRouteFixture

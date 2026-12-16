import { sessionRevocationResponseSchema } from "../../src/features/sessions/public/sessionRevocationResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const organizationAdminSessionRevokeFixture = {
  name: "organizationAdminSessionRevokeFixture",
  method: "DELETE",
  serverRoute: "/realms/:realmId/admin/sessions/:sessionId",
  body: { revoked: true },
  responseSchema: sessionRevocationResponseSchema,
} as const satisfies E2eRouteFixture

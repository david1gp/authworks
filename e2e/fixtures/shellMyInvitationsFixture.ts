import { organizationInvitationMeListResponseSchema } from "../../src/features/organizations/public/organizationInvitationMeListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellMyInvitationsFixture = {
  name: "shellMyInvitationsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/invitations",
  body: { items: [] },
  responseSchema: organizationInvitationMeListResponseSchema,
} as const satisfies E2eRouteFixture

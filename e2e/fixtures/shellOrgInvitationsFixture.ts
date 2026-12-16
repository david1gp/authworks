import { organizationInvitationListResponseSchema } from "../../src/features/organizations/public/organizationInvitationListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellOrgInvitationsFixture = {
  name: "shellOrgInvitationsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/organizations/:organizationId/invitations",
  body: { items: [] },
  responseSchema: organizationInvitationListResponseSchema,
} as const satisfies E2eRouteFixture

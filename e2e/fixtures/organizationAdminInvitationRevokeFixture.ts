import { organizationInvitationRevokeResponseSchema } from "../../src/features/organizations/public/organizationInvitationRevokeResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const organizationAdminInvitationRevokeFixture = {
  name: "organizationAdminInvitationRevokeFixture",
  method: "POST",
  serverRoute: "/realms/:realmId/organizations/:organizationId/invitations/:invitationId/revoke",
  body: { revoked: true },
  responseSchema: organizationInvitationRevokeResponseSchema,
} as const satisfies E2eRouteFixture

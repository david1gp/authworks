import { organizationMeSwitchResponseSchema } from "../../src/features/organizations/public/organizationMeSwitchResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellOrganizationSwitchFixture = {
  name: "shellOrganizationSwitchFixture",
  method: "POST",
  serverRoute: "/realms/:realmId/me/organizations/switch",
  body: {
    activeOrganizationId: "01900000-0000-7000-8000-000000000003",
    context: {
      actor: {
        actorId: "01900000-0000-7000-8000-0000000000b1",
        assurance: "authenticated",
        authenticationMethod: "trusted",
        kind: "user",
        organizationId: "01900000-0000-7000-8000-000000000003",
        realmId,
      },
      actorId: "01900000-0000-7000-8000-0000000000b1",
      kind: "organization",
      organizationId: "01900000-0000-7000-8000-000000000003",
      realmId,
    },
    organization: {
      createdAt: 1_700_000_000_000,
      id: "01900000-0000-7000-8000-000000000003",
      name: "Second organization",
      realmId,
      slug: "second-organization",
      status: "active",
      updatedAt: 1_700_000_000_000,
    },
  },
  responseSchema: organizationMeSwitchResponseSchema,
} as const satisfies E2eRouteFixture

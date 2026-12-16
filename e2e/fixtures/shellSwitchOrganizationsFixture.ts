import { organizationMeListResponseSchema } from "../../src/features/organizations/public/organizationMeListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellSwitchOrganizationsFixture = {
  name: "shellSwitchOrganizationsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/organizations",
  body: {
    items: [
      {
        membership: {
          createdAt: 1_700_000_000_000,
          id: "01900000-0000-7000-8000-0000000000c1",
          organizationId: "01900000-0000-7000-8000-000000000002",
          realmId,
          roles: ["owner"],
          updatedAt: 1_700_000_000_000,
          userId: "01900000-0000-7000-8000-0000000000b1",
        },
        organization: {
          createdAt: 1_700_000_000_000,
          id: "01900000-0000-7000-8000-000000000002",
          name: "Customer identity",
          realmId,
          slug: "customer-identity",
          status: "active",
          updatedAt: 1_700_000_000_000,
        },
      },
      {
        membership: {
          createdAt: 1_700_000_000_000,
          id: "01900000-0000-7000-8000-0000000000c2",
          organizationId: "01900000-0000-7000-8000-000000000003",
          realmId,
          roles: ["owner"],
          updatedAt: 1_700_000_000_000,
          userId: "01900000-0000-7000-8000-0000000000b1",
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
    ],
  },
  responseSchema: organizationMeListResponseSchema,
} as const satisfies E2eRouteFixture

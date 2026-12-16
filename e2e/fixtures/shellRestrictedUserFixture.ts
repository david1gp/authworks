import { userCurrentResponseSchema } from "../../src/features/users/public/userCurrentResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellRestrictedUserFixture = {
  name: "shellRestrictedUserFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me",
  body: {
    capabilities: { realmAdministrator: false, realmRead: true },
    user: {
      createdAt: 1_700_000_000_000,
      email: "user@customer.example",
      emailVerified: true,
      id: "01900000-0000-7000-8000-0000000000b1",
      profile: { displayName: "Customer user" },
      realmId,
      state: "active",
      updatedAt: 1_700_000_000_000,
      userName: "customer-user",
      verificationState: "verified",
    },
  },
  responseSchema: userCurrentResponseSchema,
} as const satisfies E2eRouteFixture

import { userEmailAddressListResponseSchema } from "../../src/features/users/public/userEmailAddressListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellEmailsFixture = {
  name: "shellEmailsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/emails",
  body: {
    items: [
      {
        createdAt: 1_700_000_000_000,
        email: "user@customer.example",
        id: "production-shell-primary-email",
        isPrimary: true,
        updatedAt: 1_700_000_000_000,
        verified: true,
        verifiedAt: 1_700_000_000_000,
        version: 1,
      },
    ],
  },
  responseSchema: userEmailAddressListResponseSchema,
} as const satisfies E2eRouteFixture

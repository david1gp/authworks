import { realmResponseSchema } from "../../src/features/realms/public/realmResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellRealmFixture = {
  name: "shellRealmFixture",
  method: "GET",
  serverRoute: "/realms/:realmId",
  body: {
    realm: {
      createdAt: 1_700_000_000_000,
      domain: "customer.example",
      domains: ["customer.example"],
      id: realmId,
      name: "customer-identity",
      status: "active",
      updatedAt: 1_700_000_100_000,
    },
  },
  responseSchema: realmResponseSchema,
} as const satisfies E2eRouteFixture

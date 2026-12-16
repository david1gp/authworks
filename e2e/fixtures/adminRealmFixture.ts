import { realmResponseSchema } from "../../src/features/realms/public/realmResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function adminRealmFixture({ realmId }: { readonly realmId: string }): E2eRouteFixture {
  return {
    name: "adminRealmFixture",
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
  }
}

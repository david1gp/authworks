import { oidcInteractionDetailsSchema } from "../../src/features/oidc/public/oidcInteractionDetailsSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "018f0000-0000-7000-8000-000000000001"
const body = {
  client_id: "018f0000-0000-7000-8000-000000000004",
  client_name: "Example app",
  realm_id: realmId,
  redirect_uri: "https://client.example/callback",
  scopes: ["openid", "profile", "mystery-scope"],
  sign_in_required: false,
}

export const consentInteractionFixture = {
  name: "consentInteractionFixture",
  method: "GET",
  serverRoute: "/oauth2/interaction",
  body,
  responseSchema: oidcInteractionDetailsSchema,
} as const satisfies E2eRouteFixture

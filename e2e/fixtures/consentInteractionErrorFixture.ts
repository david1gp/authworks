import { oidcTokenErrorSchema } from "../../src/features/oidc/public/oidcTokenErrorSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const consentInteractionErrorFixture = {
  name: "consentInteractionErrorFixture",
  method: "GET",
  serverRoute: "/oauth2/interaction",
  body: { error: "invalid_request", error_description: "The OIDC interaction is invalid." },
  responseSchema: oidcTokenErrorSchema,
} as const satisfies E2eRouteFixture

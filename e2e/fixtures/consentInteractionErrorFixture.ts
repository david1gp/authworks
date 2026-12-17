import { httpErrorResponseSchema } from "../../src/platform/http/httpErrorResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

// GET /oauth2/interaction failures use the standard HTTP error envelope (`oidcManagementErrorResponseCreate`),
// not the OAuth `{ error, error_description }` shape of the token endpoint.
export const consentInteractionErrorFixture = {
  name: "consentInteractionErrorFixture",
  method: "GET",
  serverRoute: "/oauth2/interaction",
  body: {
    error: { code: "oidc.invalid", message: "The OIDC interaction is invalid.", op: "oidcInteractionGet", status: 400 },
  },
  responseSchema: httpErrorResponseSchema,
} as const satisfies E2eRouteFixture

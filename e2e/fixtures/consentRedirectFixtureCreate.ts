import { oidcConsentBrowserResponseSchema } from "../../src/features/oidc/public/oidcConsentBrowserResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function consentRedirectFixtureCreate(redirect: string) {
  return {
    name: "consentRedirectFixture",
    method: "POST",
    serverRoute: "/oauth2/consent",
    body: { redirect },
    responseSchema: oidcConsentBrowserResponseSchema,
  } as const satisfies E2eRouteFixture
}

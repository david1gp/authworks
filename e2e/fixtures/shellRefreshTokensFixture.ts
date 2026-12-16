import { oidcRefreshTokenListResponseSchema } from "../../src/features/oidc/public/oidcRefreshTokenListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellRefreshTokensFixture = {
  name: "shellRefreshTokensFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/refresh-tokens",
  body: { items: [] },
  responseSchema: oidcRefreshTokenListResponseSchema,
} as const satisfies E2eRouteFixture

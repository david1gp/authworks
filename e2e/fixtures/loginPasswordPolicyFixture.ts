import { passwordPolicyResponseSchema } from "../../src/features/passwords/public/passwordPolicyResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const loginPasswordPolicyFixture = {
  name: "loginPasswordPolicyFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/password-policy",
  body: {
    policy: {
      lockoutDurationMs: 900_000,
      maxAgeDays: null,
      maximumAttempts: 5,
      minimumLength: 12,
      requireLowercase: false,
      requireNumber: false,
      requireSymbol: false,
      requireUppercase: false,
    },
  },
  responseSchema: passwordPolicyResponseSchema,
} as const satisfies E2eRouteFixture

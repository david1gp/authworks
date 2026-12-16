import { userAuthenticationMethodsSchema } from "../../src/features/users/public/userAuthenticationMethodsSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellAuthenticationMethodsFixture = {
  name: "shellAuthenticationMethodsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/me/authentication-methods",
  body: {
    emailOtp: { available: true },
    password: { available: true },
    passkeys: { credentials: [] },
    recoveryCodes: { available: false, generatedAt: null, remaining: 0 },
    totp: { enrolled: false, enrollments: [] },
  },
  responseSchema: userAuthenticationMethodsSchema,
} as const satisfies E2eRouteFixture

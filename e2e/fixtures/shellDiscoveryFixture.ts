import { organizationDiscoveryResponseSchema } from "../../src/features/organizations/public/organizationDiscoveryResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "01900000-0000-7000-8000-000000000001"

export const shellDiscoveryFixture = {
  name: "shellDiscoveryFixture",
  method: "GET",
  serverRoute: "/organization-discovery",
  body: {
    branding: {
      dark: { backgroundColor: "#111827", fontColor: "#f9fafb", primaryColor: "#60a5fa", warnColor: "#f87171" },
      disableWatermark: true,
      light: { backgroundColor: "#f8fafc", fontColor: "#111827", primaryColor: "#2563eb", warnColor: "#dc2626" },
      themeMode: "system",
    },
    domain: "customer.example",
    found: true,
    organization: { id: "01900000-0000-7000-8000-000000000002", name: "Customer identity", realmId },
    policy: {
      allowDomainDiscovery: true,
      allowEmailOtp: true,
      allowExternalIdentity: true,
      allowExternalIdentityAutoLinking: false,
      allowPassword: true,
      allowPasswordRecovery: true,
      allowPasskey: true,
      allowRegistration: true,
      allowedFactors: ["passkey", "totp", "email_otp"],
      minimumStepUpAssurance: "authenticated",
      preferredFactorOrder: ["passkey", "totp", "email_otp"],
      providerIds: [],
      requiredMfa: false,
      mfaInitSkipLifetimeSeconds: null,
      secondFactorCheckLifetimeSeconds: null,
      multiFactorCheckLifetimeSeconds: null,
      forceMfaLocalOnly: false,
    },
    providers: [],
  },
  responseSchema: organizationDiscoveryResponseSchema,
} as const satisfies E2eRouteFixture

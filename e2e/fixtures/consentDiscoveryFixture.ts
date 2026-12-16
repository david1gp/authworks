import { organizationDiscoveryResponseSchema } from "../../src/features/organizations/public/organizationDiscoveryResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

const realmId = "018f0000-0000-7000-8000-000000000001"
const organizationId = "018f0000-0000-7000-8000-000000000002"
const providerId = "018f0000-0000-7000-8000-000000000003"

const body = {
  branding: {
    dark: {
      backgroundColor: "#111827",
      fontColor: "#f9fafb",
      logoUrl: "https://assets.example.com/northwind-logo.svg",
      primaryColor: "#60a5fa",
      warnColor: "#f87171",
    },
    disableWatermark: true,
    legal: { privacyUrl: "https://acme.example/privacy", termsUrl: "https://acme.example/terms" },
    light: {
      backgroundColor: "#f8fafb",
      fontColor: "#111827",
      logoUrl: "https://assets.example.com/northwind-logo.svg",
      primaryColor: "#2563eb",
      warnColor: "#dc2626",
    },
    themeMode: "system",
  },
  domain: "acme.example",
  found: true,
  organization: { id: organizationId, name: "Northwind Labs", realmId },
  policy: {
    allowDomainDiscovery: true,
    allowEmailOtp: true,
    allowExternalIdentity: true,
    allowExternalIdentityAutoLinking: true,
    allowPassword: true,
    allowPasswordRecovery: true,
    allowPasskey: true,
    allowRegistration: true,
    allowedFactors: ["totp", "email_otp", "passkey"],
    minimumStepUpAssurance: "authenticated",
    preferredFactorOrder: ["totp", "email_otp", "passkey"],
    providerIds: [providerId],
    requiredMfa: false,
    mfaInitSkipLifetimeSeconds: null,
    secondFactorCheckLifetimeSeconds: null,
    multiFactorCheckLifetimeSeconds: null,
    forceMfaLocalOnly: false,
  },
  providers: [{ displayName: "GitHub", id: providerId, type: "github" }],
}

export const consentDiscoveryFixture = {
  name: "consentDiscoveryFixture",
  method: "GET",
  serverRoute: "/organization-discovery",
  body,
  responseSchema: organizationDiscoveryResponseSchema,
} as const satisfies E2eRouteFixture

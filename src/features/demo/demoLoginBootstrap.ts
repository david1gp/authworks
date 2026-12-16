import type { OrganizationDiscoveryResponse } from "../organizations/public/organizationDiscoveryResponseSchema.js"

export const demoLoginBootstrap = {
  branding: {
    dark: {
      backgroundColor: "#191919",
      fontColor: "#d4d4d4",
      logoUrl: "/favicon.svg?v=c36289c5",
      primaryColor: "#529de9",
      warnColor: "#f06a6a",
    },
    disableWatermark: true,
    legal: {
      privacyUrl: "https://example.com/privacy",
      termsUrl: "https://example.com/terms",
    },
    light: {
      backgroundColor: "#ffffff",
      fontColor: "#37352f",
      logoUrl: "/favicon.svg?v=c36289c5",
      primaryColor: "#2383e2",
      warnColor: "#e03e3e",
    },
    themeMode: "system",
  },
  domain: "acme.example",
  found: true,
  organization: {
    id: "org-acme",
    name: "Acme",
    realmId: "realm-acme",
  },
  policy: {
    allowDomainDiscovery: true,
    allowEmailOtp: true,
    allowWhatsappOtp: true,
    allowExternalIdentity: true,
    allowExternalIdentityAutoLinking: true,
    allowPassword: true,
    allowPasswordRecovery: true,
    allowPasskey: true,
    allowRegistration: true,
    providerIds: ["provider-google"],
    requiredMfa: false,
    allowedFactors: ["passkey", "totp", "email_otp"],
    preferredFactorOrder: ["passkey", "totp", "email_otp"],
    minimumStepUpAssurance: "authenticated",
    mfaInitSkipLifetimeSeconds: null,
    secondFactorCheckLifetimeSeconds: null,
    multiFactorCheckLifetimeSeconds: null,
    forceMfaLocalOnly: false,
  },
  providers: [
    {
      displayName: "Google",
      id: "provider-google",
      type: "google",
    },
  ],
} satisfies Extract<OrganizationDiscoveryResponse, { found: true }>

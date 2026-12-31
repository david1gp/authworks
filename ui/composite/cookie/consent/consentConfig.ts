export type ConsentConfig = {
  storageKey: string
  preferencesEvent: string
  changeEvent: string
}

export const defaultConsentConfig: ConsentConfig = {
  storageKey: "cookie_consent",
  preferencesEvent: "solid-ui:cookie-preferences",
  changeEvent: "solid-ui:cookie-consent-change",
}

export function resolveConsentConfig(config?: Partial<ConsentConfig>): ConsentConfig {
  return { ...defaultConsentConfig, ...config }
}

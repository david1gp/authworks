import { type ConsentConfig, defaultConsentConfig } from "./consentConfig.js"

export function openCookiePreferences(config: ConsentConfig = defaultConsentConfig): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(config.preferencesEvent))
}

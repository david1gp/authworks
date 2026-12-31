import { consentModeFromChoices } from "./consentModeFromChoices.js"
import { ensureGtag } from "./ensureGtag.js"

let consentModeInitialized = false

export function initConsentMode(): void {
  if (typeof window === "undefined" || consentModeInitialized) return

  ensureGtag()
  window.gtag?.("consent", "default", consentModeFromChoices({ statistics: false, marketing: false }))
  consentModeInitialized = true
}

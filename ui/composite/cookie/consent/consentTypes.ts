export type ConsentCategory = "statistics" | "marketing"

export type ConsentChoices = Record<ConsentCategory, boolean>

export type ConsentPreferences = ConsentChoices & {
  necessary: true
  updatedAt: string
}

export type GoogleTrackingConfig = {
  gaId?: string
  adsId?: string
}

export type ConsentModeValue = "granted" | "denied"

export type ConsentModeState = {
  ad_storage: ConsentModeValue
  analytics_storage: ConsentModeValue
  ad_user_data: ConsentModeValue
  ad_personalization: ConsentModeValue
}

export type GtagFunction = (...args: unknown[]) => void

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: GtagFunction
  }
}

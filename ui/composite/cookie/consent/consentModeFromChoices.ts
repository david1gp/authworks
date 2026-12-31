import type { ConsentChoices, ConsentModeState } from "./consentTypes.js"

export function consentModeFromChoices(choices: ConsentChoices): ConsentModeState {
  return {
    analytics_storage: choices.statistics ? "granted" : "denied",
    ad_storage: choices.marketing ? "granted" : "denied",
    ad_user_data: choices.marketing ? "granted" : "denied",
    ad_personalization: choices.marketing ? "granted" : "denied",
  }
}

import type { ConsentChoices, ConsentPreferences } from "./consentTypes.js"

export function buildPreferences(choices: ConsentChoices): ConsentPreferences {
  return {
    necessary: true,
    statistics: choices.statistics,
    marketing: choices.marketing,
    updatedAt: new Date().toISOString(),
  }
}

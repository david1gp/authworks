import { languageFromTagGet } from "./languageFromTagGet.js"
import type { Language } from "./languageSchema.js"

export function languageBrowserPreferenceGet(tags: readonly string[]): Language {
  for (const tag of tags) {
    const language = languageFromTagGet(tag)
    if (language) return language
  }
  return "en"
}

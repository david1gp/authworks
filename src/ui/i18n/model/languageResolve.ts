import { languageBrowserPreferenceGet } from "./languageBrowserPreferenceGet.js"
import { languagePreferenceLoad } from "./languagePreferenceLoad.js"
import type { Language } from "./languageSchema.js"

export function languageResolve(storage: Storage | undefined, tags: readonly string[]): Language {
  if (storage) {
    const stored = languagePreferenceLoad(storage)
    if (stored.success && stored.data) return stored.data
  }
  return languageBrowserPreferenceGet(tags)
}

import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { Language } from "./languageSchema.js"

export const i18nStore = {
  language: createSignalObject<Language>("en"),
  dictionary: createSignalObject<Record<string, string>>({}),
}

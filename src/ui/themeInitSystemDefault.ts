import * as v from "valibot"
import { themeInit, themeSet } from "#ui/interactive/theme/themeSignal.js"
import { themeLocalStorageKey, themeSchema } from "#ui/interactive/theme/themeVariant.js"

export function themeInitSystemDefault() {
  themeInit()
  let stored: string | null = null
  try {
    stored = localStorage.getItem(themeLocalStorageKey)
  } catch {}
  const parsed = v.safeParse(themeSchema, stored)
  themeSet(parsed.success ? parsed.output : "os", false)
}

import * as v from "valibot"
import { themeInit, themeSet } from "#ui/interactive/theme/themeSignal.js"
import { themeLocalStorageKey, themeSchema } from "#ui/interactive/theme/themeVariant.js"

/**
 * Applies the saved theme at app start. Without a saved choice the theme is `os` (System), so the
 * 3-way toggles show System as selected instead of the resolved light/dark value the vendored
 * `themeInit` falls back to.
 */
export function themeInitSystemDefault() {
  themeInit()
  let stored: string | null = null
  try {
    stored = localStorage.getItem(themeLocalStorageKey)
  } catch {
    // Storage may be unavailable; System is the default.
  }
  const parsed = v.safeParse(themeSchema, stored)
  themeSet(parsed.success ? parsed.output : "os", false)
}

import { themeSet, themeSignal } from "#ui/interactive/theme/themeSignal.js"
import { nextTheme3, themeIcon } from "#ui/interactive/theme/themeVariant.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"

const themeLabelKey = {
  dark: "common.theme.dark",
  light: "common.theme.light",
  os: "common.theme.system",
} as const

export function authenticatedThemeCycleStateCreate() {
  return {
    cycle: () => themeSet(nextTheme3(themeSignal.get()), true),
    icon: () => themeIcon(themeSignal.get()),
    label: () => messageTranslate(themeLabelKey[themeSignal.get()]),
  }
}

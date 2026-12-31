import { i18nStore } from "./i18nStore.js"

export function localeDateFormat(value: Date | number, options?: Intl.DateTimeFormatOptions): string {
  const timestamp = value instanceof Date ? value.getTime() : value
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return ""
  try {
    return new Intl.DateTimeFormat(i18nStore.language.get(), options).format(timestamp)
  } catch {
    return ""
  }
}

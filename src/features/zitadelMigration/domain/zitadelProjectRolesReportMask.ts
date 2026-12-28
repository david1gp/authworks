import { zitadelProjectRolesTextMask } from "./zitadelProjectRolesTextMask.js"

/** Masks every email address in every string of a report or error result. Object keys are left as they are. */
export function zitadelProjectRolesReportMask<T>(value: T): T {
  if (typeof value === "string") return zitadelProjectRolesTextMask(value) as T
  if (Array.isArray(value)) return value.map(zitadelProjectRolesReportMask) as T
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, zitadelProjectRolesReportMask(entry)]),
  ) as T
}

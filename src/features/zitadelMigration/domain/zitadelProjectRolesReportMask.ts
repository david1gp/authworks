import { zitadelProjectRolesTextMask } from "./zitadelProjectRolesTextMask.js"

export function zitadelProjectRolesReportMask<T>(value: T): T {
  if (typeof value === "string") return zitadelProjectRolesTextMask(value) as T
  if (Array.isArray(value)) return value.map(zitadelProjectRolesReportMask) as T
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, zitadelProjectRolesReportMask(entry)]),
  ) as T
}

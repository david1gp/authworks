export function authenticatedIsoDateTimeGet(value: Date | number | string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const timestamp = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value)
  if (!Number.isFinite(timestamp)) return undefined
  try {
    return new Date(timestamp).toISOString()
  } catch {
    return undefined
  }
}

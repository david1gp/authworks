export function oidcAdminDocumentOpenHrefSelect(endpoint: string, origin: string | undefined): string | undefined {
  if (origin === undefined || origin.length === 0) return undefined
  try {
    return new URL(endpoint).origin === new URL(origin).origin ? endpoint : undefined
  } catch {
    return undefined
  }
}

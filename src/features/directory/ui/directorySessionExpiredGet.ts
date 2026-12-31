export function directorySessionExpiredGet(failure: { readonly code?: string; readonly statusCode?: number }): boolean {
  return (
    failure.statusCode === 401 &&
    (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")
  )
}

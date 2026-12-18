/**
 * True only for a 401 carrying a session code: the administrator's session is gone. Any other refusal (a wrong
 * password, a forbidden action, a conflict) is never expiry and must not replace the page.
 */
export function directorySessionExpiredGet(failure: { readonly code?: string; readonly statusCode?: number }): boolean {
  return (
    failure.statusCode === 401 &&
    (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")
  )
}

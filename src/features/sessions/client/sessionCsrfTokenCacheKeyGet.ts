export function sessionCsrfTokenCacheKeyGet(options: { readonly baseUrl: string; readonly realmId: string }): string {
  return `${options.baseUrl}\n${options.realmId}`
}

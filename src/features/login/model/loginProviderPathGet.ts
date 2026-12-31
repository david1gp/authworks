export function loginProviderPathGet(providerId: string, basePath: string): string {
  return `${basePath}/idp/${encodeURIComponent(providerId)}`
}

export function oidcProjectFaviconHrefSelect(options: {
  readonly baseUrl: string
  readonly projectId: string
  readonly realmId: string
}): string {
  const base = options.baseUrl.replace(/\/$/, "")
  return `${base}/realms/${encodeURIComponent(options.realmId)}/oidc/projects/${encodeURIComponent(options.projectId)}/favicon`
}

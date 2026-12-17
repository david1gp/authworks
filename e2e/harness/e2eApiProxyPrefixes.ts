/**
 * Path prefixes that the vite dev server forwards to the Authworks API (`vite.config.ts` proxy). Single
 * source for the proxy and for the local-suite guard that fails requests reaching it unmocked. Dependency-free
 * so `vite.config.ts` can import it.
 */
export const e2eApiProxyPrefixes: readonly string[] = [
  "/.well-known",
  "/api",
  "/apple-notifications",
  "/consents",
  "/health",
  "/idps",
  "/mcp",
  "/oauth2",
  "/oidc",
  "/organization-discovery",
  "/organization-roles",
  "/organizations",
  "/realms",
  "/system",
]

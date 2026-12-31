import type { OidcAdminStatus } from "./oidcAdminStatusSchema.js"

type OidcAdminFailure = { readonly code?: string; readonly statusCode?: number }

export function oidcAdminFailureStatusSelect(failure: OidcAdminFailure): OidcAdminStatus {
  if (failure.code === "authorization.insufficient-assurance" || failure.code === "sessions.assurance-required")
    return "assurance-required"
  if (failure.code === "oidc.tenant-mismatch") return "cross-tenant"
  if (failure.code === "oidc.forbidden" || failure.statusCode === 401 || failure.statusCode === 403)
    return "permission-denied"
  return "error"
}

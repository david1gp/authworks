import { oidcResourceOwnerScope } from "../domain/oidcResourceOwnerScope.js"

export const oidcAdminScopesSupported = [
  "openid",
  "profile",
  "email",
  "phone",
  "address",
  "offline_access",
  oidcResourceOwnerScope,
] as const

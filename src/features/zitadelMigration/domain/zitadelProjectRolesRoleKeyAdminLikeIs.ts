export function zitadelProjectRolesRoleKeyAdminLikeIs(roleKey: string): boolean {
  return /admin|owner|superuser|root|manage|(^|[^a-z])own($|[^a-z])/i.test(roleKey)
}

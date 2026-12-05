/**
 * Realm administrators link from the realm home. The production admin mount already is `/realm`, so the
 * destination is the route itself; the demo mount lives under `/demo/admin` and needs its own prefix.
 */
export const adminProductionRealmAdministratorsHref = "/realm/administrators"
export const adminDemoRealmAdministratorsHref = "/demo/admin/realm/administrators"

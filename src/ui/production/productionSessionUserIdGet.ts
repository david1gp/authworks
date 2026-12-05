import type { ProductionSessionContextValue } from "./productionSessionContextValue.js"

/** The signed-in user id from the session guard, or undefined while loading or when anonymous. */
export function productionSessionUserIdGet(session: ProductionSessionContextValue): string | undefined {
  const authentication = session.guard.authentication
  return typeof authentication === "object" ? authentication.userId : undefined
}

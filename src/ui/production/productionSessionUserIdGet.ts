import type { ProductionSessionContextValue } from "./productionSessionContextValue.js"

export function productionSessionUserIdGet(session: ProductionSessionContextValue): string | undefined {
  const authentication = session.guard.authentication
  return typeof authentication === "object" ? authentication.userId : undefined
}

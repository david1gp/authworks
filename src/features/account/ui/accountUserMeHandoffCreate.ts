import { productionBootstrapHandoff } from "../../../ui/production/productionBootstrapHandoff.js"
import { productionSessionUserIdGet } from "../../../ui/production/productionSessionUserIdGet.js"
import type { ProductionSessionContextValue } from "../../../ui/production/productionSessionContextValue.js"
import type { userApiClientCreate } from "../../users/client/userApiClientCreate.js"

type UserMeGet = ReturnType<typeof userApiClientCreate>["userMeGet"]

/**
 * Serves the bootstrap `/me` to the account reads of the same page load. Conditional reads and reads after a
 * mutation or the handoff window go to the network, so profile edits always re-read fresh data.
 */
export function accountUserMeHandoffCreate(userMeGet: UserMeGet, session: ProductionSessionContextValue): UserMeGet {
  return (realmId, getOptions) => {
    if (getOptions === undefined) {
      const handed = productionBootstrapHandoff.take("user", {
        realmId,
        userId: productionSessionUserIdGet(session),
      })
      if (handed !== undefined) return Promise.resolve({ data: handed, status: "current", success: true })
    }
    return userMeGet(realmId, getOptions)
  }
}

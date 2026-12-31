import { productionBootstrapHandoff } from "../../../ui/production/productionBootstrapHandoff.js"
import type { ProductionSessionContextValue } from "../../../ui/production/productionSessionContextValue.js"
import { productionSessionUserIdGet } from "../../../ui/production/productionSessionUserIdGet.js"
import type { userApiClientCreate } from "../../users/client/userApiClientCreate.js"

type UserMeGet = ReturnType<typeof userApiClientCreate>["userMeGet"]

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

import { useLocation } from "@solidjs/router"
import { onSettled } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { confirmStateCreate } from "../../../ui/confirm/confirmStateCreate.js"
import { productionApiFetch } from "../../../ui/production/productionApiFetch.js"
import { productionRealmIdResolve } from "../../../ui/production/productionRealmIdResolve.js"
import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import { adminApiCreate } from "./adminApiCreate.js"
import { adminPageStateCreate } from "./adminPageStateCreate.js"
import { adminProductionAdapterCreate } from "./adminProductionAdapterCreate.js"
import type { AdminScreen } from "./adminScreenSchema.js"

export function adminProductionStateCreate(screen: () => AdminScreen) {
  const session = productionSessionContextGet()
  const location = useLocation()
  const fallbackRealmId = () => {
    const realm = session.guard.realm
    return typeof realm === "object" ? realm.realmId : (session.realms[0]?.id ?? "")
  }
  const baseUrl = typeof window === "undefined" ? "http://localhost" : window.location.origin
  const realmId = createSignalObject(fallbackRealmId())
  onSettled(() => {
    void productionRealmIdResolve({
      baseUrl,
      domain: typeof window === "undefined" ? "localhost" : window.location.hostname,
      fallbackRealmId: fallbackRealmId(),
    }).then(realmId.set)
  })

  const confirmState = confirmStateCreate()
  const page = adminPageStateCreate({
    adapter: adminProductionAdapterCreate({
      api: adminApiCreate({ baseUrl, fetch: productionApiFetch }),
      realmId: realmId.get,
    }),
    confirm: confirmState.confirm,
    eventFilterSearch: () => location.search,
    sessionListSearch: () => new URLSearchParams(location.search).get("q") ?? "",
    whatsappWindowSearch: () => location.search,
    reloadKey: realmId.get,
    screen,
  })

  const usersHref = () => {
    const organization = session.guard.organization
    const organizationId = typeof organization === "object" ? organization.organizationId : undefined
    const slug =
      organizationId === undefined ? undefined : session.organizations.find((item) => item.id === organizationId)?.slug
    return slug === undefined ? "/realm" : `/orgs/${slug}/users`
  }

  return { ...page, confirmState, usersHref }
}

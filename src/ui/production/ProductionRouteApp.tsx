import { useNavigate } from "@solidjs/router"
import { createEffect, Loading, lazy } from "solid-js"
import { LoginProductionAdapter } from "../../features/login/ui/LoginProductionAdapter.js"
import { recoverableChunkImport } from "../recoverableChunkImport.js"
import { ProductionStatePanel } from "./ProductionStatePanel.js"
import { productionRouteAppStateCreate } from "./productionRouteAppStateCreate.js"
import type { ProductionRouteContract } from "./productionRouteContract.js"

const ProductionAuthenticatedRouteApp = lazy(
  () => recoverableChunkImport({ load: () => import("./ProductionAuthenticatedRouteApp.js") }),
  { export: "ProductionAuthenticatedRouteApp" },
)

export function ProductionRouteApp(props: { readonly route: ProductionRouteContract }) {
  const state = productionRouteAppStateCreate(() => props.route)
  const navigate = useNavigate()
  createEffect(state.redirectTarget, (target) => {
    if (target !== undefined) navigate(target, { replace: true })
  })
  if (props.route.feature === "login") return <LoginProductionAdapter />
  return (
    <Loading fallback={<ProductionStatePanel compact state="loading" />}>
      <ProductionAuthenticatedRouteApp state={state} />
    </Loading>
  )
}

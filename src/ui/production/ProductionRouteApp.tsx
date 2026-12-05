import { useNavigate } from "@solidjs/router"
import { createEffect, Loading, lazy } from "solid-js"
import { LoginProductionAdapter } from "../../features/login/ui/LoginProductionAdapter.js"
import { recoverableChunkImport } from "../recoverableChunkImport.js"
import { ProductionStatePanel } from "./ProductionStatePanel.js"
import { productionRouteAppStateCreate } from "./productionRouteAppStateCreate.js"
import type { ProductionRouteContract } from "./productionRouteContract.js"

// Authenticated screens (admin, account, invitations, consent) load as one chunk on first use, so /login
// ships only the login adapter and the route guard state.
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
  // The hosted login owns its own branded shell and resolves its realm through runtime discovery,
  // so it must render before the session-context route guard.
  if (props.route.feature === "login") return <LoginProductionAdapter />
  return (
    <Loading fallback={<ProductionStatePanel compact state="loading" />}>
      <ProductionAuthenticatedRouteApp state={state} />
    </Loading>
  )
}

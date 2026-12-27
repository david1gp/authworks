import { createRouter } from "@solidjs/router"
import { Loading } from "solid-js"
import { LoaderSpin4Square } from "#ui/static/loaders/LoaderSpin4Square.jsx"
import { demoHubLazy } from "./demoHubLazy.js"
import { ProductionApplicationProviders } from "./production/ProductionApplicationProviders.js"
import { ProductionRouteApp } from "./production/ProductionRouteApp.js"
import type { ProductionApiContextValue } from "./production/productionApiContextValue.js"
import type { ProductionRouteContract } from "./production/productionRouteContract.js"
import { productionRouteContractMap } from "./production/productionRouteContractMap.js"
import type { ProductionSessionContextValue } from "./production/productionSessionContextValue.js"
import { productionShellContextDefault } from "./production/productionShellContextDefault.js"
import { recoverableChunkImport } from "./recoverableChunkImport.js"
import { uiRouterHistoryCreate } from "./uiRouterHistoryCreate.js"

type ProductionRouteKey = keyof typeof productionRouteContractMap

function productionRouteComponentCreate(routeKey: ProductionRouteKey) {
  const route: ProductionRouteContract = productionRouteContractMap[routeKey]
  return () => <ProductionRouteApp route={route} />
}

const Router = createRouter({
  history: uiRouterHistoryCreate(),
  routes: [
    // The demo tree is a lazy subtree under "/demo" so its fixtures load only for demo URLs. A lazy subtree
    // placeholder catches every path beneath its prefix, which is why it cannot sit at the root.
    { path: "/", component: demoHubLazy },
    {
      path: "/demo",
      children: () =>
        recoverableChunkImport({ load: () => import("./demoRouteDefinitions.js") }).then(
          (module) => module.demoRouteDefinitions,
        ),
    },
    // One entry for both paths: the sign-in page keeps its state (typed name, running step) when it leaves "/login".
    { path: ["/login", "/login/*loginPath"], component: productionRouteComponentCreate("login") },
    { path: "/consent", component: productionRouteComponentCreate("consent") },
    { path: "/account", component: productionRouteComponentCreate("account") },
    { path: "/account/*accountPath", component: productionRouteComponentCreate("account") },
    { path: "/invitations", component: productionRouteComponentCreate("invitations") },
    { path: "/invitations/*invitationPath", component: productionRouteComponentCreate("invitations") },
    { path: "/orgs", component: productionRouteComponentCreate("admin") },
    { path: "/orgs/*orgPath", component: productionRouteComponentCreate("admin") },
    { path: "/realm", component: productionRouteComponentCreate("admin") },
    { path: "/realm/*realmPath", component: productionRouteComponentCreate("admin") },
    { path: "/admin", component: productionRouteComponentCreate("admin") },
    { path: "/admin/*adminPath", component: productionRouteComponentCreate("admin") },
  ],
})

export function UiRouter(props: {
  readonly api?: ProductionApiContextValue
  readonly session?: ProductionSessionContextValue
}) {
  return (
    <ProductionApplicationProviders
      api={props.api ?? productionShellContextDefault.api}
      session={props.session ?? productionShellContextDefault.session}
    >
      <Loading
        fallback={
          <div class="grid min-h-screen place-items-center">
            <LoaderSpin4Square class="size-8 text-accent" />
          </div>
        }
      >
        <Router />
      </Loading>
    </ProductionApplicationProviders>
  )
}

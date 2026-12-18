import { render } from "@solidjs/web"
import { themeInit } from "#ui/interactive/theme/themeSignal.js"
import { languageInitialize } from "./i18n/model/languageInitialize.js"
import { productionApiErrorLogInstall } from "./production/productionApiErrorLogInstall.js"
import { productionApiFetchVisibilityClearInstall } from "./production/productionApiFetchVisibilityClearInstall.js"
import { productionApplicationContextsCreate } from "./production/productionApplicationContextsCreate.js"
import { productionFetchMutationResetInstall } from "./production/productionFetchMutationResetInstall.js"
import { productionLegacyAdminCacheRemove } from "./production/productionLegacyAdminCacheRemove.js"
import { productionShellContextDefault } from "./production/productionShellContextDefault.js"
import { productionWindowErrorLogInstall } from "./production/productionWindowErrorLogInstall.js"
import { UiRouter } from "./UiRouter.js"
import "./tailwind.css"

const root = document.getElementById("app")

if (root) {
  themeInit()
  productionFetchMutationResetInstall(window)
  productionApiFetchVisibilityClearInstall(document)
  productionApiErrorLogInstall()
  productionWindowErrorLogInstall(window)
  productionLegacyAdminCacheRemove(() => window.localStorage)
  const contexts =
    window.location.pathname === "/" || window.location.pathname.startsWith("/demo")
      ? Promise.resolve(productionShellContextDefault)
      : productionApplicationContextsCreate()
  void Promise.all([languageInitialize(window), contexts]).then(([, resolvedContexts]) => {
    render(() => <UiRouter api={resolvedContexts.api} session={resolvedContexts.session} />, root)
  })
}

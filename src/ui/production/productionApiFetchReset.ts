import { productionApiFetchReuse } from "./productionApiFetchReuse.js"
import { productionBootstrapHandoff } from "./productionBootstrapHandoff.js"

export function productionApiFetchReset(): void {
  productionApiFetchReuse.clear()
  productionBootstrapHandoff.clear()
}

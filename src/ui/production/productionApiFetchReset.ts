import { productionApiFetchReuse } from "./productionApiFetchReuse.js"
import { productionBootstrapHandoff } from "./productionBootstrapHandoff.js"

/**
 * Drops every shared or reusable GET and the bootstrap handoff. Mutations already call this; tests use it between
 * cases.
 */
export function productionApiFetchReset(): void {
  productionApiFetchReuse.clear()
  productionBootstrapHandoff.clear()
}

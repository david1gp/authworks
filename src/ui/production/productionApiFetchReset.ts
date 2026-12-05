import { productionApiFetchReuse } from "./productionApiFetchReuse.js"

/** Drops every shared or reusable GET. Mutations already call this; tests use it between cases. */
export function productionApiFetchReset(): void {
  productionApiFetchReuse.clear()
}

import { productionBootstrapHandoffCreate } from "./productionBootstrapHandoffCreate.js"

/**
 * Per-page-load handoff of the bootstrap reads. The window covers the first page reads after bootstrap; later
 * navigation and reloads fetch fresh data. Every mutation clears it through `productionApiFetchReset`.
 */
export const productionBootstrapHandoff = productionBootstrapHandoffCreate({
  now: () => Date.now(),
  windowMs: 10_000,
})

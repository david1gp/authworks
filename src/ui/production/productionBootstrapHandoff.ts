import { productionBootstrapHandoffCreate } from "./productionBootstrapHandoffCreate.js"

export const productionBootstrapHandoff = productionBootstrapHandoffCreate({
  now: () => Date.now(),
  windowMs: 10_000,
})

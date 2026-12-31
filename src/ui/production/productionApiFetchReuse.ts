import { productionApiFetchLookupTtlGet } from "./productionApiFetchLookupTtlGet.js"
import { productionApiFetchReuseCreate } from "./productionApiFetchReuseCreate.js"

export const productionApiFetchReuse = productionApiFetchReuseCreate({
  baseFetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  ttlForPath: productionApiFetchLookupTtlGet,
  windowMs: 2000,
})

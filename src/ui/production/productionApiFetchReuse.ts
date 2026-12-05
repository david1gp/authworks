import { productionApiFetchReuseCreate } from "./productionApiFetchReuseCreate.js"

// The window is short on purpose: it only collapses the duplicate reads a single page load makes.
/** Per-page-load GET reuse shared by every production API client. */
export const productionApiFetchReuse = productionApiFetchReuseCreate({
  baseFetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  windowMs: 2000,
})

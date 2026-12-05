import { productionApiFetchLookupTtlGet } from "./productionApiFetchLookupTtlGet.js"
import { productionApiFetchReuseCreate } from "./productionApiFetchReuseCreate.js"

// Non-lookup GETs keep the short window on purpose: it only collapses the duplicate reads a single page load makes.
// Lookup GETs (roles, projects, teams, realm, organizations) may stay reusable for a minute; visibility changes,
// any non-GET and sign-out clear them.
/** Per-page-load GET reuse shared by every production API client. */
export const productionApiFetchReuse = productionApiFetchReuseCreate({
  baseFetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  ttlForPath: productionApiFetchLookupTtlGet,
  windowMs: 2000,
})

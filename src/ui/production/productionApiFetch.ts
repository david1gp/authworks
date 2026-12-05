import { productionApiFetchReuse } from "./productionApiFetchReuse.js"

/** Browser fetch for production UI API clients. Shares identical GETs within one page load. */
export const productionApiFetch = productionApiFetchReuse.fetch

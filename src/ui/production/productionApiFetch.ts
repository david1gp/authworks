import { httpRequestIdHeaderSet } from "../../platform/http/httpRequestIdHeaderSet.js"
import { productionApiFetchReuse } from "./productionApiFetchReuse.js"

/** Browser fetch for production UI API clients. Shares identical GETs within one page load and sends `x-request-id`. */
export const productionApiFetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response> = (
  input,
  init,
) => {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  httpRequestIdHeaderSet(headers)
  return productionApiFetchReuse.fetch(input, { ...init, headers })
}

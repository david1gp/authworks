import { httpRequestIdHeaderSet } from "../../platform/http/httpRequestIdHeaderSet.js"
import { productionApiFetchReuse } from "./productionApiFetchReuse.js"

export const productionApiFetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response> = (
  input,
  init,
) => {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  httpRequestIdHeaderSet(headers)
  return productionApiFetchReuse.fetch(input, { ...init, headers })
}

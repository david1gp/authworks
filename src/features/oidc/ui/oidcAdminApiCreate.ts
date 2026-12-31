import { userApiClientCreate } from "../../users/client/userApiClientCreate.js"
import { oidcApiClientCreate } from "../client/oidcApiClientCreate.js"

type OidcAdminFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export function oidcAdminApiCreate(options: {
  readonly baseUrl: string
  readonly csrfToken?: string
  readonly fetch?: OidcAdminFetch
}) {
  const browserFetch: OidcAdminFetch = (input, init) =>
    (options.fetch ?? fetch)(input, { ...init, credentials: "same-origin" })

  return {
    oidc: oidcApiClientCreate({
      baseUrl: options.baseUrl,
      ...(options.csrfToken === undefined ? {} : { csrfToken: options.csrfToken }),
      fetch: browserFetch,
    }),
    users: userApiClientCreate({ baseUrl: options.baseUrl, fetch: browserFetch }),
  }
}

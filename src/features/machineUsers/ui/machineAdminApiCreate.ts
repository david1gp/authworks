import { machineUserApiClientCreate } from "../client/machineUserApiClientCreate.js"

type MachineAdminFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export function machineAdminApiCreate(options: {
  readonly baseUrl: string
  readonly csrfToken?: string
  readonly fetch?: MachineAdminFetch
}) {
  const browserFetch: MachineAdminFetch = (input, init) =>
    (options.fetch ?? fetch)(input, { ...init, credentials: "same-origin" })

  return machineUserApiClientCreate({
    baseUrl: options.baseUrl,
    ...(options.csrfToken === undefined ? {} : { csrfToken: options.csrfToken }),
    fetch: browserFetch,
  })
}

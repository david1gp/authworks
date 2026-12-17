import * as v from "valibot"

type LiveMachineApiResult = { readonly body: unknown; readonly status: number }

const tokenResponseSchema = v.looseObject({ access_token: v.string(), token_type: v.string() })
const protectedResponseSchema = v.looseObject({
  credential: v.looseObject({ kind: v.string() }),
  machineUser: v.looseObject({ userName: v.string() }),
})

async function liveMachineApiJson(response: Response): Promise<LiveMachineApiResult> {
  const text = await response.text()
  try {
    return { body: JSON.parse(text) as unknown, status: response.status }
  } catch {
    return { body: text, status: response.status }
  }
}

/** Requests an OAuth2 client_credentials access token with the machine user's client id and secret. */
export async function liveMachineTokenRequest(
  baseUrl: string,
  clientId: string,
  clientSecret: string,
): Promise<{ readonly accessToken?: string; readonly body: unknown; readonly status: number }> {
  const result = await liveMachineApiJson(
    await fetch(`${baseUrl}/oauth2/token`, {
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
      headers: { origin: baseUrl },
      method: "POST",
    }),
  )
  const parsed = v.safeParse(tokenResponseSchema, result.body)
  return parsed.success ? { ...result, accessToken: parsed.output.access_token } : result
}

/** Calls the machine-protected API probe with a bearer credential or an `x-api-key` header. */
export async function liveMachineProtectedApiCall(
  baseUrl: string,
  realmId: string,
  credential: { readonly kind: "api-key" | "bearer"; readonly value: string },
): Promise<{ readonly body: unknown; readonly machineUserName?: string; readonly status: number }> {
  const headers: Record<string, string> =
    credential.kind === "bearer" ? { authorization: `Bearer ${credential.value}` } : { "x-api-key": credential.value }
  const result = await liveMachineApiJson(
    await fetch(`${baseUrl}/realms/${encodeURIComponent(realmId)}/protected-api`, { headers }),
  )
  const parsed = v.safeParse(protectedResponseSchema, result.body)
  return parsed.success ? { ...result, machineUserName: parsed.output.machineUser.userName } : result
}

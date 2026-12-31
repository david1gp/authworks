import { expect, test } from "bun:test"
import { passwordPolicyDefaults } from "../public/passwordPolicyDefaults.js"
import { passwordApiClientCreate } from "./passwordApiClientCreate.js"

test("the password policy read omits cookies so a member's session does not turn it into the administrator read", async () => {
  const requests: { readonly credentials: RequestCredentials | undefined; readonly url: string }[] = []
  const client = passwordApiClientCreate({
    baseUrl: "https://login.example.com",
    fetch: async (input, init) => {
      requests.push({ credentials: init?.credentials, url: String(input) })
      return Response.json({ policy: { ...passwordPolicyDefaults, minimumLength: 16 } })
    },
  })

  const result = await client.passwordPolicyGet("realm-one")

  expect(result.success).toBe(true)
  if (result.success) expect(result.data.policy.minimumLength).toBe(16)
  expect(requests).toEqual([{ credentials: "omit", url: "https://login.example.com/realms/realm-one/password-policy" }])
})

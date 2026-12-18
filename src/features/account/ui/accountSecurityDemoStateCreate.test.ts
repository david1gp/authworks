import { expect, mock, test } from "bun:test"
import { createRoot, flush } from "solid-js"

mock.module("@solidjs/router", () => ({
  useLocation: () => ({ pathname: "/demo/account", search: "" }),
}))

const { accountSecurityDemoStateCreate } = await import("./accountSecurityDemoStateCreate.js")

test("demo connected applications paginate and only revoke after confirmation, including unloaded families", async () => {
  await createRoot((dispose) => {
    const state = accountSecurityDemoStateCreate(() => "refresh-tokens")
    expect(state.refreshTokens().map((token) => token.clientName)).toEqual(["Acme Dashboard"])
    expect(state.refreshTokensNextPageToken()).toBe("demo-next-page")
    return async () => {
      flush()
      const pending = state.refreshTokensRevokeAll()
      flush()
      expect(state.confirmation.open()).toBe(true)
      state.confirmation.cancel()
      await pending
      flush()
      expect(state.refreshTokens()[0]?.status).toBe("active")

      const revoke = state.refreshTokensRevokeAll()
      flush()
      state.confirmation.accept()
      await revoke
      flush()
      expect(state.refreshTokens()[0]?.status).toBe("revoked")
      state.refreshTokensLoadMore()
      flush()
      expect(state.refreshTokens().map((token) => token.status)).toEqual(["revoked", "revoked"])
      expect(state.refreshTokensNextPageToken()).toBeUndefined()
      dispose()
    }
  })()
})

test("demo add passkey registers one more fixture passkey, alternating synced and device-bound ones", () => {
  createRoot((dispose) => {
    const state = accountSecurityDemoStateCreate(() => "overview")
    expect(state.passkeys()).toHaveLength(2)
    return () => {
      flush()
      state.passkeyAdd()
      flush()
      expect(state.passkeys()).toHaveLength(3)
      expect(state.methods().passkeys.credentials).toHaveLength(3)
      expect(state.passkeys()[2]?.backedUp).toBe(true)
      expect(new Set(state.passkeys().map((credential) => credential.id)).size).toBe(3)
      dispose()
    }
  })()
})

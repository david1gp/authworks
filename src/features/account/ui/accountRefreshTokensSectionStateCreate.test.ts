import { expect, test } from "bun:test"
import { createRoot, flush } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { OidcRefreshTokenMetadata } from "../../oidc/public/oidcRefreshTokenMetadataSchema.js"
import { accountRefreshTokensSectionStateCreate } from "./accountRefreshTokensSectionStateCreate.js"

const token = (familyId: string, status: OidcRefreshTokenMetadata["status"]): OidcRefreshTokenMetadata => ({
  clientId: "01900000-0000-7000-8000-000000000031",
  clientName: "Example application",
  createdAt: 1,
  expiresAt: 2,
  familyId,
  lastUsedAt: null,
  revokedAt: status === "revoked" ? 3 : null,
  scope: ["openid"],
  status,
})

test("connected application summary counts only loaded families and keeps the next page available", () => {
  createRoot((dispose) => {
    const tokens = createSignalObject([token("one", "active")])
    const nextPage = createSignalObject<string | undefined>("cursor")
    const state = accountRefreshTokensSectionStateCreate(tokens.get, nextPage.get)

    expect(state.summaryValue()).toBe("1 application shown")
    expect(state.summaryStatus()).toBe("1 active shown")
    expect(state.summaryFacts()).toEqual(["1 application", "Example application"])
    expect(state.canRevokeAll()).toBe(true)
    return () => {
      flush()
      tokens.set([token("one", "revoked")])
      flush()
      expect(state.summaryStatus()).toBe("Available")
      tokens.set([token("one", "revoked"), token("two", "expired")])
      flush()
      nextPage.set(undefined)
      flush()
      expect(state.summaryValue()).toBe("2 applications shown")
      expect(state.summaryStatus()).toBe("No active applications")
      expect(state.summaryFacts()).toEqual(["No active applications"])
      expect(state.canRevokeAll()).toBe(false)
      dispose()
    }
  })()
})

test("application revocation dispatches only from the open dialog for a still-active family", () => {
  createRoot((dispose) => {
    const tokens = createSignalObject([token("one", "active"), token("two", "revoked")])
    const state = accountRefreshTokensSectionStateCreate(tokens.get, () => undefined)
    const revoked: string[] = []
    const revoke = async (id: string) => {
      revoked.push(id)
    }

    state.tokenRevoke("one", revoke)
    state.dialogOpenChange("missing", true)
    expect(state.dialogOpen("missing")).toBe(false)
    return () => {
      flush()
      state.dialogOpenChange("one", true)
      state.tokenRevoke("two", revoke)
      flush()
      state.dialogOpenChange("two", true)
      state.tokenRevoke("two", revoke)
      flush()
      state.dialogOpenChange("one", true)
      flush()
      tokens.set([token("one", "expired"), token("two", "revoked")])
      state.tokenRevoke("one", revoke)
      flush()
      tokens.set([token("one", "active"), token("two", "revoked")])
      state.tokenRevoke("one", revoke)
      flush()
      tokens.set([token("two", "revoked")])
      flush()
      expect(state.dialogOpen("one")).toBe(false)
      state.tokenRevoke("one", revoke)
      flush()
      expect(revoked).toEqual(["one"])
      dispose()
    }
  })()
})

test("revoke-all requires its own labelled dialog and closes when no eligible families remain", () => {
  createRoot((dispose) => {
    const tokens = createSignalObject([token("one", "active")])
    const state = accountRefreshTokensSectionStateCreate(tokens.get, () => undefined)
    let calls = 0
    const revoke = async () => {
      calls += 1
    }

    state.tokensRevokeAll(revoke)
    return () => {
      flush()
      state.dialogOpenChange("one", true)
      flush()
      state.allDialogOpenChange(true)
      flush()
      expect(state.dialogOpen("one")).toBe(false)
      expect(state.allDialogOpen()).toBe(true)
      state.tokensRevokeAll(revoke)
      flush()
      tokens.set([token("one", "revoked")])
      flush()
      expect(state.allDialogOpen()).toBe(false)
      state.tokensRevokeAll(revoke)
      flush()
      state.allDialogOpenChange(true)
      flush()
      expect(state.allDialogOpen()).toBe(false)
      expect(calls).toBe(1)
      dispose()
    }
  })()
})

test("applications are one summary tile; Manage reveals the rows and revocation runs through the shared confirmation", async () => {
  const source = await Bun.file(new URL("./AccountRefreshTokensSection.tsx", import.meta.url)).text()
  flush()
  expect(source).toContain("<AccountPanel")
  expect(source).toContain("icon={mdiKeyChain}")
  expect(source).toContain("facts={state.summaryFacts()}")
  expect(source).toContain('manageLabel={messageTranslate("account.tile.manage")}')
  expect(source).toContain('description={messageTranslate("account.refreshTokens.description")}')
  expect(source).toContain("title={token.clientName}")
  expect(source).toContain('messageTranslate("account.refreshTokens.scopeCount", { count: token.scope.length })')
  expect(source).toContain('when={token.status === "active"}')
  expect(source).toContain("onClick={() => void props.state.refreshTokenRevoke(token.familyId)}")
  expect(source).toContain("onClick={() => void props.state.refreshTokensRevokeAll()}")
  expect(source).toContain("onClick={props.state.refreshTokensLoadMore}")
  expect(source).not.toContain("<AuthenticatedDialog")
  expect(source).not.toContain("AuthenticatedToolbar")
})

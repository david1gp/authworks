import { expect, test } from "bun:test"
import { flush, createRoot } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { SessionMe } from "../../sessions/public/sessionMeSchema.js"
import { accountSessionsSectionStateCreate } from "./accountSessionsSectionStateCreate.js"

const session = (id: string, current: boolean): SessionMe => ({
  assurance: "authenticated",
  authenticationMethod: "password",
  createdAt: 1,
  current,
  device: {},
  expiresAt: 2,
  id,
  lastUsedAt: 1,
  revokedAt: null,
})

test("session detail dialogs select one visible session without changing session data", () => {
  createRoot((dispose) => {
    const sessions = createSignalObject([session("current", true), session("other", false)])
    const state = accountSessionsSectionStateCreate(sessions.get)

    expect(state.summaryValue()).toBe("2 active sessions")
    expect(state.summaryFacts()).toEqual(["2 active sessions", "Unknown device (this device)"])
    expect(state.summaryStatus()).toBe("Current session")
    return () => {
      flush()
      state.dialogOpenChange("current", true)
      flush()
      expect(state.dialogOpen("current")).toBe(true)
      state.dialogOpenChange("other", true)
      flush()
      expect(state.dialogOpen("current")).toBe(false)
      expect(state.dialogOpen("other")).toBe(true)
      sessions.set([session("current", true)])
      flush()
      expect(state.summaryValue()).toBe("1 active session")
      expect(state.dialogOpen("other")).toBe(false)
      state.dialogOpenChange("missing", true)
      flush()
      expect(state.dialogOpen("missing")).toBe(false)
      state.dialogOpenChange("current", true)
      flush()
      state.dialogOpenChange("current", false)
      flush()
      expect(state.dialogOpen("current")).toBe(false)
      expect(sessions.get()).toHaveLength(1)
      dispose()
    }
  })()
})

test("revoke dispatch requires an open non-current session even when data changes", () => {
  createRoot((dispose) => {
    const sessions = createSignalObject([session("current", true), session("other", false)])
    const state = accountSessionsSectionStateCreate(sessions.get)
    const revoked: string[] = []
    const revoke = async (id: string) => {
      revoked.push(id)
    }

    state.sessionRevoke("other", revoke)
    return () => {
      flush()
      state.dialogOpenChange("current", true)
      state.sessionRevoke("current", revoke)
      flush()
      state.dialogOpenChange("other", true)
      state.sessionRevoke("other", revoke)
      flush()
      sessions.set([session("current", true), session("other", true)])
      state.sessionRevoke("other", revoke)
      flush()
      expect(revoked).toEqual(["other"])
      dispose()
    }
  })()
})

test("sessions are one summary tile; Manage reveals the rows and only other sessions can be revoked", async () => {
  const source = await Bun.file(new URL("./AccountSessionsSection.tsx", import.meta.url)).text()
  flush()
  expect(source).toContain("<AccountPanel")
  expect(source).toContain("icon={mdiDevices}")
  expect(source).toContain("facts={state.summaryFacts()}")
  expect(source).toContain('manageLabel={messageTranslate("account.tile.manage")}')
  expect(source).toContain('description={messageTranslate("account.sessions.description")}')
  expect(source).toContain("<Show when={!session.current}>")
  expect(source).toContain("onClick={() => void props.state.sessionRevoke(session.id)}")
  expect(source).not.toContain("<AuthenticatedDialog")
  expect(source).not.toContain("AuthenticatedToolbar")
})

import { expect, test } from "bun:test"
import { createRoot, flush } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { AccountSecurityHistoryItem } from "../public/accountSecurityHistoryItemSchema.js"
import { accountSecurityHistorySectionStateCreate } from "./accountSecurityHistorySectionStateCreate.js"

test("activity summary counts loaded events and updates when another page arrives", () => {
  createRoot((dispose) => {
    const history = createSignalObject<AccountSecurityHistoryItem[]>([])
    const state = accountSecurityHistorySectionStateCreate(history.get)
    expect(state.summaryStatus()).toBe("No security activity is available")
    expect(state.summaryValue()).toBe("0 events shown")
    return () => {
      flush()
      history.set([{ category: "sessions", displayCode: "session.created", id: "one", occurredAt: 1 }])
      flush()
      expect(state.summaryStatus()).toBe("Available")
      expect(state.summaryValue()).toBe("1 event shown")
      history.set([
        ...history.get(),
        { category: "sessions", displayCode: "session.revoked", id: "two", occurredAt: 2 },
      ])
      flush()
      expect(state.summaryValue()).toBe("2 events shown")
      dispose()
    }
  })()
})

test("activity is one summary tile that previews the latest events and keeps pagination in its View all area", async () => {
  const source = await Bun.file(new URL("./AccountSecurityHistorySection.tsx", import.meta.url)).text()
  flush()
  expect(source).toContain("<AccountPanel")
  expect(source).toContain("icon={mdiHistory}")
  expect(source).toContain('manageLabel={messageTranslate("account.tile.viewAll")}')
  expect(source).toContain("manageIcon={mdiFormatListBulleted}")
  expect(source).toContain("props.state.securityHistory().slice(0, 3)")
  expect(source.indexOf("preview={")).toBeLessThan(source.indexOf("data-security-history-list"))
  expect(source.indexOf("data-security-history-list")).toBeLessThan(
    source.indexOf("onClick={props.state.securityHistoryLoadMore}"),
  )
  expect(source).not.toContain("AuthenticatedDialog")
  expect(source).toContain("sessionDeviceLocationGet(item)")
  expect(source).toContain("item.ipAddress")
})

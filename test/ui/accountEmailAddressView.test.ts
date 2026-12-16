import { expect, test } from "bun:test"

test("email addresses are one summary tile; its Manage button reveals the list with the helper copy", async () => {
  const source = await Bun.file(
    new URL("../../src/features/account/ui/AccountEmailAddressView.tsx", import.meta.url),
  ).text()

  expect(source).toContain("<AccountPanel")
  expect(source).toContain("facts={state.summaryFacts()}")
  expect(source).toContain('manageLabel={messageTranslate("account.tile.manage")}')
  expect(source).toContain('description={messageTranslate("account.profile.emailDescription")}')
  // Add and refresh live in the opened area's header; the tile itself has no second action.
  expect(source).toContain("<AccountAreaButton")
  expect(source).not.toContain("<AccountDisclosure")
  expect(source).not.toContain("<AuthenticatedSection")
})

test("address rows carry the row actions; the add dialog is last and mutations stay behind explicit buttons", async () => {
  const source = await Bun.file(
    new URL("../../src/features/account/ui/AccountEmailAddressView.tsx", import.meta.url),
  ).text()

  const row = source.indexOf("<For each={props.addresses}>")
  const listEnd = source.indexOf("</ul>", row)
  const dialog = source.indexOf("<AuthenticatedDialog")
  expect(row).toBeGreaterThan(-1)
  expect(source.slice(row, listEnd)).toContain("title={address.email}")
  expect(source.slice(row, listEnd)).toContain("disabled={!address.verified || props.actionId !== undefined}")
  expect(source.slice(row, listEnd)).toContain("disabled={address.isPrimary || props.actionId !== undefined}")
  expect(source.slice(row, listEnd)).toContain("onClick={() => props.onPrimarySet(address.id)}")
  expect(source.slice(row, listEnd)).toContain("onClick={() => props.onRemove(address.id)}")
  // The only dialog is the add flow with its start, verify and resend steps.
  expect(source.match(/<AuthenticatedDialog/g)).toHaveLength(1)
  expect(dialog).toBeGreaterThan(listEnd)
  expect(source.slice(dialog)).toContain("onSubmit={props.onAddStart}")
  expect(source.slice(dialog)).toContain("onSubmit={props.onAddVerify}")
  expect(source.slice(dialog)).toContain("onClick={props.onAddResend}")
})

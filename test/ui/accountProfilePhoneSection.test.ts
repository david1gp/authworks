import { expect, test } from "bun:test"

test("phone tile shows the number and its pending state, with Edit or Add as its one action that opens the dialog", async () => {
  const source = await Bun.file(
    new URL("../../src/features/account/ui/AccountProfilePhoneSection.tsx", import.meta.url),
  ).text()

  expect(source).toContain("<AccountPanel")
  expect(source).toContain("facts={facts()}")
  // An unset phone reads as one facts segment, never as a "Not set" value or a status pill.
  expect(source).toContain('messageTranslate("account.facts.phoneNone")')
  expect(source).not.toContain('messageTranslate("account.profile.notSet")')
  expect(source).toContain('messageTranslate("account.profile.verificationPending")')
  expect(source).toContain("<AccountTileAction")
  expect(source).toContain('messageTranslate(props.phoneNumber ? "account.tile.edit" : "account.tile.add")')
  expect(source).toContain("icon={props.phoneNumber ? mdiPencilOutline : mdiPlus}")
  expect(source).toContain("onClick={() => props.onAddDialogOpenChange(true)}")
  // The tile has no management list, so there is no Manage toggle and no description in the summary.
  expect(source).not.toContain("manageLabel")
  expect(source.slice(0, source.indexOf("<AuthenticatedDialog"))).not.toContain("description={")
  expect(source.indexOf("<AuthenticatedDialog")).toBeLessThan(source.indexOf("onSubmit={props.onStart}"))
  expect(source.indexOf("<AuthenticatedDialog")).toBeLessThan(source.indexOf("onSubmit={props.onVerify}"))
  expect(source.match(/<AuthenticatedDialog/g)).toHaveLength(1)
  expect(source).not.toContain("<AuthenticatedSection")
  expect(source).not.toContain("<AccountDisclosure")
})

import { expect, test } from "bun:test"
import { flush, createRoot } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { UserEmailAddress } from "../../users/public/userEmailAddressSchema.js"
import { accountEmailAddressViewStateCreate } from "./accountEmailAddressViewStateCreate.js"

const address = (id: string, isPrimary: boolean, verified: boolean): UserEmailAddress => ({
  createdAt: 1,
  email: `${id}@example.com`,
  id,
  isPrimary,
  updatedAt: 1,
  verified,
  verifiedAt: verified ? 1 : null,
  version: 1,
})

test("email tile facts follow the primary address, other verified addresses and pending verifications", () => {
  createRoot((dispose) => {
    const addresses = createSignalObject<readonly UserEmailAddress[]>([])
    const state = accountEmailAddressViewStateCreate(addresses.get)

    expect(state.summaryFacts()).toEqual(["Email not set"])
    return () => {
      flush()
      addresses.set([address("first", true, true), address("second", false, false)])
      flush()
      expect(state.summaryFacts()).toEqual(["first@example.com (primary)", "1 pending"])
      addresses.set([address("first", false, false), address("second", true, true), address("third", false, true)])
      flush()
      expect(state.summaryFacts()).toEqual(["second@example.com (primary)", "1 more", "1 pending"])
      dispose()
    }
  })()
})

test("email row selection opens only its own dialog and closes when its address is removed", () => {
  createRoot((dispose) => {
    const addresses = createSignalObject<readonly UserEmailAddress[]>([
      address("first", true, true),
      address("second", false, true),
    ])
    const state = accountEmailAddressViewStateCreate(addresses.get)

    return () => {
      flush()
      state.dialogOpenChange("second", true)
      flush()
      expect(state.dialogOpen("first")).toBe(false)
      expect(state.dialogOpen("second")).toBe(true)
      state.dialogOpenChange("first", false)
      flush()
      expect(state.dialogOpen("second")).toBe(true)
      addresses.set([address("first", true, true)])
      flush()
      expect(state.dialogOpen("second")).toBe(false)
      state.dialogOpenChange("first", true)
      flush()
      state.dialogOpenChange("first", false)
      flush()
      expect(state.dialogOpen("first")).toBe(false)
      dispose()
    }
  })()
})

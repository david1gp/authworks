import type { Accessor } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { UserEmailAddress } from "../../users/public/userEmailAddressSchema.js"

/** Presentation-only selection; account mutations and verification challenges remain adapter-owned. */
export function accountEmailAddressViewStateCreate(addresses: Accessor<readonly UserEmailAddress[]>) {
  const selectedId = createSignalObject<string | undefined>(undefined)
  const primary = () => addresses().find((address) => address.isPrimary)
  /** Primary address, other verified addresses and addresses waiting for verification, e.g. `a@b.c (primary) · 1 pending`. */
  const summaryFacts = () => {
    const all = addresses()
    const primaryAddress = primary()
    const pending = all.filter((address) => !address.verified).length
    const more = all.filter((address) => address.verified && address !== primaryAddress).length
    return [
      primaryAddress === undefined
        ? messageTranslate("account.profile.emailMissing")
        : messageTranslate("account.facts.emailPrimary", { email: primaryAddress.email }),
      ...(more > 0 ? [messageTranslate("account.facts.emailMore", { count: more })] : []),
      ...(pending > 0 ? [messageTranslate("account.facts.emailPending", { count: pending })] : []),
    ]
  }
  const dialogOpen = (id: string) => selectedId.get() === id && addresses().some((address) => address.id === id)
  const dialogOpenChange = (id: string, open: boolean) => {
    if (open) {
      selectedId.set(id)
      return
    }
    if (selectedId.get() === id) selectedId.set(undefined)
  }

  return { dialogOpen, dialogOpenChange, summaryFacts }
}

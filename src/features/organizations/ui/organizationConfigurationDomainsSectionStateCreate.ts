import { onCleanup } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

/** Local clipboard state; claim lifecycle is owned by the screen and removal is confirmed by the page state. */
export function organizationConfigurationDomainsSectionStateCreate() {
  const copied = createSignalObject(false)
  let copyTimer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(copyTimer))

  return {
    copied: copied.get,
    copyRecord: async (value: string) => {
      try {
        await navigator.clipboard.writeText(value)
        clearTimeout(copyTimer)
        copied.set(true)
        copyTimer = setTimeout(() => copied.set(false), 2000)
      } catch {
        copied.set(false)
      }
    },
  }
}

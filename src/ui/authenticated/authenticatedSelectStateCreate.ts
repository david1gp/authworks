import { createEffect } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { authenticatedSelectAriaControlsApply } from "./authenticatedSelectAriaControlsApply.js"

export function authenticatedSelectStateCreate() {
  const open = createSignalObject(false)
  const container = createSignalObject<HTMLElement | undefined>(undefined)
  let rememberedId: string | undefined

  createEffect(
    () => [container.get(), open.get()] as const,
    ([element, isOpen]) => {
      const trigger = element?.querySelector("button")
      if (trigger === null || trigger === undefined) return
      const apply = () => {
        rememberedId = authenticatedSelectAriaControlsApply({ open: isOpen, rememberedId, trigger })
      }
      apply()
      const observer = new MutationObserver(apply)
      observer.observe(trigger, { attributeFilter: ["aria-controls"] })
      return () => observer.disconnect()
    },
  )

  return {
    containerSet: (element: HTMLElement) => container.set(element),
    open: open.get,
    openChange: (next: boolean) => open.set(next),
  }
}

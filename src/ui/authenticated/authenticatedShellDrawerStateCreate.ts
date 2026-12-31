import { createEffect } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

export const authenticatedShellDrawerAttribute = "data-authenticated-drawer"

export function authenticatedShellDrawerStateCreate() {
  const open = createSignalObject(false)
  let trigger: HTMLElement | undefined
  let panel: HTMLElement | undefined

  createEffect(open.get, (visible) => {
    if (visible) panel?.focus()
  })

  const close = () => open.set(false)
  const dismiss = () => {
    if (!open.get()) return
    close()
    trigger?.focus()
  }

  return {
    open: open.get,
    triggerSet: (element: HTMLElement) => {
      trigger = element
    },
    panelSet: (element: HTMLElement) => {
      panel = element
    },
    toggle: () => (open.get() ? dismiss() : open.set(true)),
    close,
    dismiss,
    keyDown: (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !open.get()) return
      if (
        event.target instanceof Element &&
        event.target.closest(`[role=dialog]:not([${authenticatedShellDrawerAttribute}])`)
      )
        return
      event.preventDefault()
      dismiss()
    },
  }
}

import { createEffect } from "solid-js"

/** Keeps the current tab visible when navigation changes on a narrow screen. */
export function authenticatedTabsStateCreate(active: () => string) {
  let nav: HTMLElement | undefined
  createEffect(active, () => {
    queueMicrotask(() => {
      const current = nav?.querySelector<HTMLElement>('[aria-current="page"]')
      if (!nav || !current) return
      const left = current.offsetLeft - nav.offsetLeft
      if (left < nav.scrollLeft || left + current.offsetWidth > nav.scrollLeft + nav.clientWidth) {
        nav.scrollLeft = left - nav.clientWidth / 2 + current.offsetWidth / 2
      }
    })
  })
  return {
    navSet: (element: HTMLElement) => {
      nav = element
    },
  }
}

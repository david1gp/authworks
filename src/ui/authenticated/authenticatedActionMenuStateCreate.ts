export function authenticatedActionMenuStateCreate(options: { readonly onOpenChange: (open: boolean) => void }) {
  let pending: (() => void) | undefined
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined

  const pendingRun = () => {
    if (fallbackTimer !== undefined) clearTimeout(fallbackTimer)
    fallbackTimer = undefined
    const action = pending
    pending = undefined
    action?.()
  }

  const focusablesGet = (current: HTMLElement): readonly HTMLElement[] => {
    const container = current.closest("[role='menu']")
    if (container === null) return []
    return [...container.querySelectorAll<HTMLElement>("[role='menuitem']:not([aria-disabled='true'])")]
  }
  const keyNavigate = (event: KeyboardEvent, current: HTMLElement) => {
    const buttons = focusablesGet(current)
    const currentIndex = buttons.indexOf(current)
    if (event.key === "ArrowDown") {
      event.preventDefault()
      buttons[(currentIndex + 1) % buttons.length]?.focus()
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus()
    } else if (event.key === "Home") {
      event.preventDefault()
      buttons[0]?.focus()
    } else if (event.key === "End") {
      event.preventDefault()
      buttons[buttons.length - 1]?.focus()
    } else if (event.key === "Escape") {
      options.onOpenChange(false)
    }
  }
  return {
    select: (item: { readonly disabled?: boolean; readonly onSelect: () => void }) => () => {
      if (item.disabled) return
      options.onOpenChange(false)
      pending = item.onSelect
      if (fallbackTimer !== undefined) clearTimeout(fallbackTimer)
      fallbackTimer = setTimeout(pendingRun, 250)
    },
    finalFocus: () => {
      if (pending === undefined) return
      setTimeout(pendingRun, 0)
    },
    itemKeyDown:
      () =>
      (event: KeyboardEvent & { currentTarget: HTMLElement }): void => {
        if (event.key === "Enter" || event.key === " ") return
        keyNavigate(event, event.currentTarget)
      },
  }
}

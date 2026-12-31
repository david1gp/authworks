export function authenticatedSelectAriaControlsApply(input: {
  readonly open: boolean
  readonly rememberedId?: string
  readonly trigger?: Element
}): string | undefined {
  const { open, rememberedId, trigger } = input
  if (trigger === undefined) return rememberedId

  if (!open) {
    const current = trigger.getAttribute("aria-controls") ?? rememberedId
    trigger.removeAttribute("aria-controls")
    return current ?? undefined
  }

  if (rememberedId !== undefined && trigger.getAttribute("aria-controls") === null) {
    trigger.setAttribute("aria-controls", rememberedId)
  }
  return rememberedId
}

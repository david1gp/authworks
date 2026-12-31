export function directoryRowClickHandlerCreate(open: () => void): (event: MouseEvent) => void {
  return (event) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const target = event.target
    if (target instanceof Element && target.closest("a, button, input, select, textarea, label") !== null) return
    open()
  }
}

/**
 * Row-level click handler for tables whose row is a stretched link: a click anywhere on the row that
 * does not land on an interactive child (link, button, input, select) runs `open`. Modified clicks
 * are left to the browser so ctrl/cmd-click on the inner link still opens a new tab.
 */
export function directoryRowClickHandlerCreate(open: () => void): (event: MouseEvent) => void {
  return (event) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const target = event.target
    if (target instanceof Element && target.closest("a, button, input, select, textarea, label") !== null) return
    open()
  }
}

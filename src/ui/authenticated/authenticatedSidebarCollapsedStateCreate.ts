import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { authenticatedSidebarCollapsedParse } from "./authenticatedSidebarCollapsedParse.js"
import { authenticatedSidebarCollapsedStorageKey } from "./authenticatedSidebarCollapsedStorageKey.js"

function initialRead(): boolean {
  try {
    return authenticatedSidebarCollapsedParse(window.localStorage.getItem(authenticatedSidebarCollapsedStorageKey))
  } catch {
    return false
  }
}

export function authenticatedSidebarCollapsedStateCreate() {
  const collapsed = createSignalObject<boolean>(initialRead())

  const set = (value: boolean) => {
    collapsed.set(value)
    try {
      window.localStorage.setItem(authenticatedSidebarCollapsedStorageKey, value ? "1" : "0")
    } catch {}
  }

  return { collapsed: collapsed.get, set, toggle: () => set(!collapsed.get()) }
}

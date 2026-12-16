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

/** Desktop icon-rail state, persisted in localStorage (storage may be unavailable). */
export function authenticatedSidebarCollapsedStateCreate() {
  const collapsed = createSignalObject<boolean>(initialRead())

  const set = (value: boolean) => {
    collapsed.set(value)
    try {
      window.localStorage.setItem(authenticatedSidebarCollapsedStorageKey, value ? "1" : "0")
    } catch {
      // Optional preference storage; the signal already switched.
    }
  }

  return { collapsed: collapsed.get, set, toggle: () => set(!collapsed.get()) }
}

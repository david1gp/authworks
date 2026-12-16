import { useLocation } from "@solidjs/router"
import { createEffect } from "solid-js"
import { authenticatedShellDrawerStateCreate } from "./authenticatedShellDrawerStateCreate.js"
import { authenticatedSidebarCollapsedStateCreate } from "./authenticatedSidebarCollapsedStateCreate.js"
import { authenticatedSuiteAppUrls } from "./authenticatedSuiteAppUrls.js"

/**
 * Layout state of the suite shell shared by the production and demo shells: the persisted desktop
 * icon rail, the mobile drawer (closes on every navigation) and the suite app URLs.
 */
export function authenticatedShellStateCreate() {
  const location = useLocation()
  const collapsed = authenticatedSidebarCollapsedStateCreate()
  const drawer = authenticatedShellDrawerStateCreate()

  // The drawer closes on every navigation, however the route changed.
  createEffect(
    () => location.pathname,
    () => {
      drawer.close()
    },
  )

  return {
    collapsed: collapsed.collapsed,
    collapseToggle: collapsed.toggle,
    drawer,
    navigationClose: drawer.close,
    suiteAppUrls: () => authenticatedSuiteAppUrls(typeof window === "undefined" ? "" : window.location.hostname),
  }
}

export type AuthenticatedShellState = ReturnType<typeof authenticatedShellStateCreate>

import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedSidebarLinkClass } from "./authenticatedSidebarLinkClass.js"

/** Full class string for one compact navigation row (the sidebar row style) in its active or inactive tone. */
export function authenticatedNavigationLinkClassGet(active: boolean) {
  return classMerge(authenticatedSidebarLinkClass, "w-auto px-3", active && "bg-hover font-medium")
}

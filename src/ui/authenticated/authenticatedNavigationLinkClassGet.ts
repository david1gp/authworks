import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedSidebarLinkClass } from "./authenticatedSidebarLinkClass.js"

export function authenticatedNavigationLinkClassGet(active: boolean) {
  return classMerge(authenticatedSidebarLinkClass, "w-auto px-3", active && "bg-hover font-medium")
}

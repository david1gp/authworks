import type { AuthenticatedSidebarItem } from "./authenticatedSidebarItem.js"

export type AuthenticatedSidebarSection = {
  readonly items: readonly AuthenticatedSidebarItem[]
  readonly key: string
  readonly label?: string | undefined
}

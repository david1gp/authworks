import type { AuthenticatedSidebarItem } from "./authenticatedSidebarItem.js"

/** A labelled group of sidebar destinations; an unlabelled section renders its rows without a heading. */
export type AuthenticatedSidebarSection = {
  readonly items: readonly AuthenticatedSidebarItem[]
  readonly key: string
  readonly label?: string | undefined
}

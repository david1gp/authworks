import { mdiChevronLeft } from "@adaptive-ds/mdi/mdiChevronLeft.js"
import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedIconButton } from "./AuthenticatedIconButton.js"

/** Sidebar header row: the scope selector plus the desktop-only collapse button (stacked in the rail). */
export function AuthenticatedSidebarHeader(props: {
  readonly children: JSX.Element
  readonly collapsed: boolean
  readonly onCollapseToggle: () => void
}) {
  const label = () =>
    props.collapsed ? messageTranslate("shell.nav.expandSidebar") : messageTranslate("shell.nav.collapseSidebar")
  return (
    <div class={classMerge("flex shrink-0 items-center gap-1 px-2", props.collapsed ? "flex-col py-2" : "h-11")}>
      {props.children}
      <AuthenticatedIconButton
        class="hidden size-8 shrink-0 lg:flex"
        expanded={!props.collapsed}
        icon={props.collapsed ? mdiChevronRight : mdiChevronLeft}
        iconClass="size-5 rtl:-scale-x-100"
        label={label()}
        onClick={props.onCollapseToggle}
      />
    </div>
  )
}

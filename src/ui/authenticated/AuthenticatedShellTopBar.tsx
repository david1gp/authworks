import { mdiMenu } from "@adaptive-ds/mdi/mdiMenu.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedIconButton } from "./AuthenticatedIconButton.js"
import { authenticatedShellDrawerId } from "./authenticatedShellDrawerId.js"
import { type JSX } from "@solidjs/web"

/** Compact top bar (below `lg`) with the drawer button and the current scope brand. */
export function AuthenticatedShellTopBar(props: {
  readonly children?: JSX.Element
  readonly drawerOpen: boolean
  readonly onToggle: () => void
  readonly triggerRef: (element: HTMLElement) => void
}) {
  return (
    <div class="sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b bg-surface px-2 lg:hidden">
      <AuthenticatedIconButton
        class="size-9"
        controls={authenticatedShellDrawerId}
        expanded={props.drawerOpen}
        icon={mdiMenu}
        iconClass="size-5"
        label={messageTranslate("shell.nav.openNavigation")}
        onClick={props.onToggle}
        ref={props.triggerRef}
      />
      {props.children}
    </div>
  )
}

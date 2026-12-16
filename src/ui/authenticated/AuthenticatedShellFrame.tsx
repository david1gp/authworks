import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedDensityContext } from "./AuthenticatedDensityContext.js"
import { AuthenticatedShellTopBar } from "./AuthenticatedShellTopBar.js"
import { authenticatedShellDrawerAttribute } from "./authenticatedShellDrawerStateCreate.js"
import { authenticatedShellDrawerId } from "./authenticatedShellDrawerId.js"
import { authenticatedShellMainId } from "./authenticatedShellMainId.js"
import type { AuthenticatedShellState } from "./authenticatedShellStateCreate.js"
import { type JSX } from "@solidjs/web"

/**
 * Suite shell layout shared by the production and demo shells: a 220px sidebar (`w-16` icon rail when
 * collapsed) from `lg`, an off-canvas drawer with a compact top bar below. The content column is full
 * width; the main area keeps the page gutter and lets page headers bleed to its edges.
 *
 * `sidebar` renders the sidebar content for the rail (`collapsed`) or the drawer (never collapsed).
 */
export function AuthenticatedShellFrame(props: {
  readonly banner?: JSX.Element
  readonly children: JSX.Element
  readonly drawerLabel: string
  readonly shell: AuthenticatedShellState
  readonly sidebar: (collapsed: boolean) => JSX.Element
  readonly topBarBrand?: JSX.Element
}) {
  const shell = props.shell
  return (
    <div
      class="authenticated-canvas flex min-h-dvh bg-background text-foreground"
      onKeyDown={shell.drawer.keyDown}
    >
      <a
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:p-2"
        href={`#${authenticatedShellMainId}`}
      >
        {messageTranslate("shell.nav.skipToContent")}
      </a>
      <aside
        class={classMerge(
          "sticky top-0 hidden h-dvh shrink-0 border-e lg:block",
          shell.collapsed() ? "w-16" : "w-[220px]",
        )}
        data-sidebar={shell.collapsed() ? "collapsed" : "expanded"}
      >
        {props.sidebar(shell.collapsed())}
      </aside>
      <Show when={shell.drawer.open()}>
        <div
          class="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={(event) => event.target === event.currentTarget && shell.drawer.dismiss()}
        >
          <aside
            {...{ [authenticatedShellDrawerAttribute]: "" }}
            aria-label={props.drawerLabel}
            aria-modal="true"
            class="h-full w-[220px] max-w-[85vw] border-e outline-hidden"
            id={authenticatedShellDrawerId}
            ref={shell.drawer.panelSet}
            role="dialog"
            tabindex={-1}
          >
            {props.sidebar(false)}
          </aside>
        </div>
      </Show>
      <div class="flex min-w-0 flex-1 flex-col">
        {props.banner}
        <AuthenticatedShellTopBar
          drawerOpen={shell.drawer.open()}
          onToggle={shell.drawer.toggle}
          triggerRef={shell.drawer.triggerSet}
        >
          {props.topBarBrand}
        </AuthenticatedShellTopBar>
        <main
          class="authenticated-shell-main min-w-0 flex-1 px-4 pb-4 md:px-6 md:pb-6"
          data-density="compact"
          id={authenticatedShellMainId}
        >
          <AuthenticatedDensityContext value="compact">{props.children}</AuthenticatedDensityContext>
        </main>
      </div>
    </div>
  )
}

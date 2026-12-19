import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedDensityContext } from "./AuthenticatedDensityContext.js"
import { AuthenticatedShellTopBar } from "./AuthenticatedShellTopBar.js"
import { authenticatedShellDrawerId } from "./authenticatedShellDrawerId.js"
import { authenticatedShellDrawerAttribute } from "./authenticatedShellDrawerStateCreate.js"
import { authenticatedShellMainId } from "./authenticatedShellMainId.js"
import type { AuthenticatedShellState } from "./authenticatedShellStateCreate.js"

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
  readonly sidebar: (collapsed: () => boolean) => JSX.Element
  readonly topBarBrand?: JSX.Element
}) {
  const shell = props.shell
  return (
    <div class="authenticated-canvas flex min-h-dvh bg-background text-foreground" onKeyDown={shell.drawer.keyDown}>
      <a
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-background focus:p-2"
        href={`#${authenticatedShellMainId}`}
      >
        {messageTranslate("shell.nav.skipToContent")}
      </a>
      <Show when={shell.drawer.open()}>
        <div class="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={shell.drawer.dismiss} />
      </Show>
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-modal reflects the open mobile drawer state; behaviour kept */}
      <aside
        {...{ [authenticatedShellDrawerAttribute]: "" }}
        aria-label={props.drawerLabel}
        aria-modal={shell.drawer.open() ? "true" : undefined}
        class={classMerge(
          "fixed inset-y-0 z-40 w-[220px] max-w-[85vw] shrink-0 border-e outline-hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:max-w-none",
          !shell.drawer.open() && "hidden",
          shell.collapsed() ? "lg:w-16" : "lg:w-[220px]",
        )}
        data-sidebar={shell.collapsed() ? "collapsed" : "expanded"}
        id={authenticatedShellDrawerId}
        ref={shell.drawer.panelSet}
        role={shell.drawer.open() ? "dialog" : undefined}
        tabindex={-1}
      >
        {props.sidebar(() => !shell.drawer.open() && shell.collapsed())}
      </aside>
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

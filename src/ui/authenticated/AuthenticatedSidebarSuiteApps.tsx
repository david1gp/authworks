import { For, Show } from "solid-js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedSidebarLink } from "./AuthenticatedSidebarLink.js"
import { authenticatedSuiteApps } from "./authenticatedSuiteApps.js"
import type { AuthenticatedSuiteAppUrls } from "./authenticatedSuiteAppUrls.js"

/** Pinned "Apps" section linking the other suite apps (external links; the label is hidden in the rail). */
export function AuthenticatedSidebarSuiteApps(props: {
  readonly collapsed: boolean
  readonly urls: AuthenticatedSuiteAppUrls
}) {
  return (
    <section aria-label={messageTranslate("shell.nav.apps")} class="shrink-0 border-t px-2 pt-2 pb-2">
      <Show when={!props.collapsed}>
        <p class="m-0 mb-1 px-2 text-xs font-semibold text-muted-foreground">{messageTranslate("shell.nav.apps")}</p>
      </Show>
      <div class="flex flex-col gap-0.5">
        <For each={authenticatedSuiteApps}>
          {(app) => (
            <AuthenticatedSidebarLink
              collapsed={props.collapsed}
              href={props.urls[app.key]}
              icon={app.icon}
              label={app.label}
            />
          )}
        </For>
      </div>
    </section>
  )
}

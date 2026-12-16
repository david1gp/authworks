import { For, Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedSidebarHeader } from "./AuthenticatedSidebarHeader.js"
import { AuthenticatedSidebarLink } from "./AuthenticatedSidebarLink.js"
import { AuthenticatedSidebarSuiteApps } from "./AuthenticatedSidebarSuiteApps.js"
import type { AuthenticatedSidebarSection } from "./authenticatedSidebarSection.js"
import type { AuthenticatedSuiteAppUrls } from "./authenticatedSuiteAppUrls.js"
import { type JSX } from "@solidjs/web"

/**
 * Suite sidebar content: scope selector header, labelled nav sections, optional pinned Apps section and the
 * user footer. `collapsed` renders the icon rail; the mobile drawer always renders the full sidebar.
 */
export function AuthenticatedSidebar(props: {
  readonly collapsed: boolean
  readonly footer: JSX.Element
  readonly header: JSX.Element
  readonly notice?: JSX.Element
  readonly navigationLabel: string
  readonly onCollapseToggle: () => void
  readonly onNavigate: () => void
  readonly sections: readonly AuthenticatedSidebarSection[]
  readonly suiteAppUrls?: AuthenticatedSuiteAppUrls | undefined
}) {
  return (
    <div class="flex h-full min-h-0 flex-col bg-surface text-foreground" data-density="compact">
      <AuthenticatedSidebarHeader collapsed={props.collapsed} onCollapseToggle={props.onCollapseToggle}>
        {props.header}
      </AuthenticatedSidebarHeader>
      <nav aria-label={props.navigationLabel} class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1 pb-2">
        <For each={props.sections}>
          {(section) => (
            <div class={classMerge("flex flex-col gap-0.5", props.collapsed && "not-first:border-t not-first:pt-3")}>
              <Show when={section.label !== undefined && !props.collapsed}>
                <p class="m-0 mb-0.5 px-2 text-xs font-semibold text-muted-foreground">{section.label}</p>
              </Show>
              <For each={section.items}>
                {(item) => (
                  <AuthenticatedSidebarLink
                    collapsed={props.collapsed}
                    current={item.current}
                    href={item.href}
                    icon={item.icon}
                    label={item.label}
                    onNavigate={props.onNavigate}
                  />
                )}
              </For>
            </div>
          )}
        </For>
      </nav>
      {props.notice}
      <Show when={props.suiteAppUrls}>
        {(urls) => <AuthenticatedSidebarSuiteApps collapsed={props.collapsed} urls={urls()} />}
      </Show>
      <footer class="shrink-0 border-t p-2">{props.footer}</footer>
    </div>
  )
}

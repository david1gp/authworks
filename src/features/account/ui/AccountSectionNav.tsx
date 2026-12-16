import { useLocation } from "@solidjs/router"
import { For } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { accountSectionNavStateCreate } from "./accountSectionNavStateCreate.js"

/**
 * In-page section navigation of the account workspace: an underline tab row of anchor links that jump to
 * the stable section ids, styled like `AuthenticatedTabs`. It sticks under the page header from `sm` and
 * scrolls sideways on a phone. The links author `aria-current` themselves (`location`/`false`), because the
 * router would otherwise mark every same-page hash link as the current page.
 */
export function AccountSectionNav() {
  const location = useLocation()
  // The router handles hash links without a `hashchange` event, so follow its location instead.
  const nav = accountSectionNavStateCreate(() => location.hash)
  return (
    <div
      class="authenticated-page-bleed z-[9] border-b bg-background sm:sticky sm:top-11"
      data-account-section-nav
    >
      <nav
        aria-label={messageTranslate("account.nav.label")}
        class="flex gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        <For each={nav.items()}>
          {(item) => (
            <a
              aria-current={nav.isActive(item.id) ? "location" : "false"}
              class={classMerge(
                "-mb-px flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
                nav.isActive(item.id)
                  ? "border-accent font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              href={item.href}
            >
              <Icon aria-hidden="true" class="size-4" path={item.icon} />
              <span>{messageTranslate(item.label)}</span>
            </a>
          )}
        </For>
      </nav>
    </div>
  )
}

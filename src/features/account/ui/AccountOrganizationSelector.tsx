import { For, Show } from "solid-js"
import { Button } from "#ui/interactive/button/Button.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationMe } from "../../organizations/public/organizationMeSchema.js"
import { AccountOrganizationBrandMark } from "./AccountOrganizationBrandMark.js"
import { accountOrganizationSelectorStateCreate } from "./accountOrganizationSelectorStateCreate.js"

/**
 * Organization picker for the account Access section. Small membership sets render as an ARIA tab
 * list with roving focus and arrow-key navigation; more than eight memberships fall back to a
 * native select, which stays usable on a phone.
 */
export function AccountOrganizationSelector(props: {
  readonly activeOrganizationId?: string
  readonly onSelect: (organizationId: string) => void
  readonly organizations: readonly OrganizationMe[]
  readonly panelId: string
  readonly viewedOrganizationId?: string
}) {
  const state = accountOrganizationSelectorStateCreate({
    activeOrganizationId: () => props.activeOrganizationId,
    onSelect: (organizationId) => props.onSelect(organizationId),
    organizations: () => props.organizations,
    viewedOrganizationId: () => props.viewedOrganizationId,
  })
  return (
    <Show
      when={props.organizations.length <= 8}
      fallback={
        <label class="grid gap-1 px-3 pt-2.5" for={`${props.panelId}-select`}>
          <span class="sr-only">{messageTranslate("account.access.organizationSelector")}</span>
          <AuthenticatedSelect
            getOptions={() => [...state.organizationIds()]}
            id={`${props.panelId}-select`}
            valueSignal={state.selectValue}
            valueText={state.valueText}
          />
        </label>
      }
    >
      {/* Underline tabs scroll sideways on a narrow viewport instead of wrapping the row. */}
      <div
        aria-label={messageTranslate("account.access.organizationSelector")}
        class="flex min-w-0 gap-1 overflow-x-auto border-b border-border-subtle px-3 [scrollbar-width:none]"
        role="tablist"
      >
        <For each={props.organizations}>
          {(item) => {
            const id = () => item.organization.id
            const selected = () => state.selected(id())
            return (
              <Button
                aria-controls={props.panelId}
                aria-selected={selected() ? "true" : "false"}
                class={classMerge(
                  "-mb-px h-9 shrink-0 gap-1.5 rounded-none border-0 border-b-2 px-2.5 text-sm whitespace-nowrap shadow-none focus-visible:ring-accent",
                  selected()
                    ? "border-accent font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
                id={`${props.panelId}-tab-${id()}`}
                onClick={() => state.tabSelect(id())}
                onKeyDown={state.tabKeyDown}
                ref={(element) => state.tabRefSet(id(), element)}
                role="tab"
                tabindex={state.tabIndexGet(id())}
                type="button"
                variant="none"
              >
                <AccountOrganizationBrandMark branding={item.branding} class="size-5 border-0 bg-muted shadow-none" />
                <span>{item.organization.name}</span>
                <Show when={props.organizations.length > 1 && id() === props.activeOrganizationId}>
                  <span class="rounded-full bg-accent-soft px-1.5 text-xs font-medium text-accent">
                    {messageTranslate("account.access.active")}
                  </span>
                </Show>
              </Button>
            )
          }}
        </For>
      </div>
    </Show>
  )
}

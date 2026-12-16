import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { mdiChevronUp } from "@adaptive-ds/mdi/mdiChevronUp.js"
import { mdiTune } from "@adaptive-ds/mdi/mdiTune.js"
import { children, createUniqueId, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPanelFacts } from "./AccountPanelFacts.js"
import { AccountPanelStatus } from "./AccountPanelStatus.js"
import { type JSX } from "@solidjs/web"

/**
 * One account area as a compact summary tile: a 40px accent-tinted icon box, the title with one status icon,
 * a single read-only facts line, and the tile's one action button. Changes live behind that button:
 *
 * - `manageLabel` makes it toggle the management area (`children`, with the optional `description` and
 *   header `actions`) as a full-width area directly under the tile's grid row (`manageIcon` defaults to the
 *   tune icon).
 * - `tileAction` places an existing dialog trigger or direct action in the tile instead.
 *
 * The area stays mounted while collapsed so URL-driven dialogs keep working. `preview` is extra read-only
 * content shown in the tile only while the area is collapsed. The root is `display: contents` (see
 * `AccountTileGrid`), so the tile and its area are separate grid items inside one labelled region.
 */
export function AccountPanel(props: {
  readonly actions?: JSX.Element
  readonly children?: JSX.Element
  readonly class?: string
  readonly description?: string
  readonly facts?: readonly string[]
  readonly icon: string
  readonly id?: string
  readonly manageIcon?: string
  readonly manageLabel?: string
  readonly notice?: JSX.Element
  readonly preview?: JSX.Element
  readonly status?: string
  readonly statusTone?: AuthenticatedStatusTone
  readonly tileAction?: JSX.Element
  readonly title: string
  readonly tone?: "danger"
}) {
  const open = createSignalObject(false)
  const areaId = createUniqueId()
  const danger = () => props.tone === "danger"
  const preview = children(() => props.preview)
  const notice = children(() => props.notice)
  const bodyVisible = () => (props.facts !== undefined && props.facts.length > 0) || notice() !== undefined
  return (
    <section aria-label={props.title} class="contents" data-account-panel>
      <div
        class={classMerge(
          "grid min-h-[4.25rem] min-w-0 scroll-mt-28 grid-cols-[2.5rem_minmax(0,1fr)_auto] content-start items-center gap-x-3 gap-y-0.5 rounded-panel border bg-background p-3 transition-colors md:[grid-column:span_var(--account-tile-span-md,1)] xl:[grid-column:span_var(--account-tile-span,2)]",
          danger() ? "border-danger/35" : open.get() ? "border-accent/60" : "border-border-subtle",
          props.class,
        )}
        data-account-tile
        data-open={open.get() ? "" : undefined}
        id={props.id}
      >
        <span
          class={classMerge(
            "col-start-1 row-span-2 row-start-1 grid size-10 place-items-center self-start rounded-control",
            danger() ? "bg-danger-soft text-danger" : "bg-accent/10 text-accent",
          )}
        >
          <Icon aria-hidden="true" class="size-6" path={props.icon} />
        </span>
        <div
          class={classMerge(
            "col-start-2 row-start-1 flex min-w-0 items-center gap-1.5",
            bodyVisible() ? "self-center sm:self-end" : "row-span-2 self-center",
          )}
        >
          <h3 class="m-0 min-w-0 break-words text-sm font-semibold">{props.title}</h3>
          <Show when={props.status}>
            {(status) => <AccountPanelStatus label={status()} tone={props.statusTone ?? "neutral"} />}
          </Show>
        </div>
        <div
          class={classMerge(
            "shrink-0 self-center max-sm:justify-self-start",
            props.manageLabel
              ? "col-start-3 row-start-1"
              : "max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-3 max-sm:pt-1 sm:col-start-3 sm:row-start-1",
            bodyVisible() || !props.manageLabel ? "sm:row-span-2" : "row-span-2",
          )}
        >
          <Show when={props.manageLabel}>
            {(label) => (
              <AuthenticatedButton
                aria-controls={areaId}
                aria-expanded={open.get() ? "true" : "false"}
                aria-label={messageTranslate("account.tile.actionFor", { action: label(), title: props.title })}
                icon={props.manageIcon ?? mdiTune}
                iconRight={open.get() ? mdiChevronUp : mdiChevronDown}
                onClick={() => open.set(!open.get())}
                variant="outline"
              >
                {label()}
              </AuthenticatedButton>
            )}
          </Show>
          {props.tileAction}
        </div>
        <div class="col-span-2 col-start-2 row-start-2 min-w-0 self-start sm:col-span-1" hidden={!bodyVisible()}>
          <Show when={props.facts !== undefined && props.facts.length > 0}>
            <AccountPanelFacts facts={props.facts ?? []} />
          </Show>
          {notice()}
        </div>
        <Show when={!open.get() && preview() !== undefined}>
          <div class="col-span-2 col-start-2 row-start-3 min-w-0 pt-1">{preview()}</div>
        </Show>
      </div>
      <div
        class="col-span-full min-w-0 overflow-hidden rounded-panel border border-border-subtle bg-background [&>*]:min-w-0"
        data-account-panel-area
        hidden={!open.get()}
        id={areaId}
      >
        <Show when={props.description !== undefined || props.actions !== undefined}>
          <div class="flex min-w-0 items-start gap-2 border-b border-border-subtle px-3 py-1.5">
            <p class="m-0 min-w-0 flex-1 self-center text-xs text-muted-foreground">{props.description}</p>
            <Show when={props.actions}>
              {(actions) => <div class="flex shrink-0 items-center gap-0.5">{actions()}</div>}
            </Show>
          </div>
        </Show>
        {props.children}
      </div>
    </section>
  )
}

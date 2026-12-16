import { mdiAlertCircleOutline } from "@adaptive-ds/mdi/mdiAlertCircleOutline.js"
import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { mdiChevronUp } from "@adaptive-ds/mdi/mdiChevronUp.js"
import { createUniqueId, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { type JSX } from "@solidjs/web"

/**
 * One account area as a compact summary tile: icon, title, one state icon, and a single read-only line of
 * key facts. Changes live behind the tile's one action button:
 *
 * - `manageLabel` makes that button toggle the management area (`children`, with the optional
 *   `description` and header `actions`) as a full-width area directly under the tile's grid row.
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
  readonly icon: string
  readonly manageLabel?: string
  readonly preview?: JSX.Element
  readonly status?: string
  readonly statusTone?: AuthenticatedStatusTone
  readonly summary?: JSX.Element
  readonly tileAction?: JSX.Element
  readonly title: string
  readonly tone?: "danger"
  readonly wide?: boolean
}) {
  const open = createSignalObject(false)
  const areaId = createUniqueId()
  const danger = () => props.tone === "danger"
  return (
    <section aria-label={props.title} class="contents" data-account-panel>
      <div
        class={classMerge(
          "flex min-h-[4.5rem] min-w-0 items-start gap-3 rounded-panel border bg-background px-3 py-3 transition-colors md:[grid-column:span_var(--account-tile-span-md,1)] xl:[grid-column:span_var(--account-tile-span,2)]",
          danger() ? "border-danger/35" : open.get() ? "border-accent/60" : "border-border-subtle",
          props.wide && "[--account-tile-span-md:2] [--account-tile-span:6]",
          props.class,
        )}
        data-account-tile
        data-open={open.get() ? "" : undefined}
      >
        <span
          class={classMerge(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-control",
            danger() ? "bg-danger-soft text-danger" : "bg-surface text-muted-foreground",
          )}
        >
          <Icon aria-hidden="true" class="size-4" path={props.icon} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex min-w-0 items-center gap-1.5">
            <h3 class="m-0 min-w-0 break-words text-sm font-semibold">{props.title}</h3>
            <Show when={props.status}>
              {(status) => (
                <span class="inline-flex shrink-0" title={status()}>
                  <Icon
                    aria-hidden="true"
                    class={classMerge(
                      "size-4",
                      props.statusTone === "success" ? "text-success" : "text-warning",
                    )}
                    path={props.statusTone === "success" ? mdiCheckCircleOutline : mdiAlertCircleOutline}
                  />
                  <span class="sr-only">{status()}</span>
                </span>
              )}
            </Show>
          </div>
          <Show when={props.summary}>
            {(summary) => <p class="m-0 mt-0.5 min-w-0 break-words text-sm text-muted-foreground">{summary()}</p>}
          </Show>
          <Show when={props.preview !== undefined && !open.get()}>{props.preview}</Show>
        </div>
        <div class="shrink-0">
          <Show when={props.manageLabel}>
            {(label) => (
              <AuthenticatedButton
                aria-controls={areaId}
                aria-expanded={open.get() ? "true" : "false"}
                aria-label={messageTranslate("account.tile.actionFor", { action: label(), title: props.title })}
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

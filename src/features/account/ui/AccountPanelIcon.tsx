import { mdiAlertCircle } from "@adaptive-ds/mdi/mdiAlertCircle.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"

/**
 * The tile's subject icon: a bare large line icon (accent, or red for danger tiles) with the tile's one status
 * as a small badge on its bottom-right corner (green check = configured/active, alert = not configured). The
 * status text stays available to assistive technology and as tooltip. Neutral status shows no badge.
 */
export function AccountPanelIcon(props: {
  readonly icon: string
  readonly status?: string
  readonly statusTone?: AuthenticatedStatusTone
  readonly tone?: "danger"
}) {
  const badgeTone = () => (props.status === undefined || props.statusTone === "neutral" ? undefined : props.statusTone)
  return (
    <span
      class={classMerge(
        "relative inline-flex shrink-0 self-start",
        props.tone === "danger" ? "text-danger" : "text-accent",
      )}
      data-account-status={props.status === undefined ? undefined : (props.statusTone ?? "neutral")}
      title={props.status}
    >
      <Icon aria-hidden="true" class="size-8" path={props.icon} />
      <Show when={badgeTone()}>
        {(tone) => (
          <span
            aria-hidden="true"
            class="absolute -right-1 -bottom-1 inline-flex rounded-full bg-background ring-2 ring-background"
          >
            <Icon
              aria-hidden="true"
              class={classMerge(
                "size-4",
                tone() === "success" ? "text-success" : tone() === "danger" ? "text-danger" : "text-warning",
              )}
              path={tone() === "success" ? mdiCheckCircle : mdiAlertCircle}
            />
          </span>
        )}
      </Show>
      <Show when={props.status}>{(status) => <span class="sr-only">{status()}</span>}</Show>
    </span>
  )
}

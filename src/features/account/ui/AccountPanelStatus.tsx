import { mdiAlertCircleOutline } from "@adaptive-ds/mdi/mdiAlertCircleOutline.js"
import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"

/** The tile's one status: a state icon with the status text for assistive technology and as tooltip. */
export function AccountPanelStatus(props: { readonly label: string; readonly tone: AuthenticatedStatusTone }) {
  const ok = () => props.tone === "success"
  return (
    <span class="inline-flex shrink-0" data-account-status={props.tone} title={props.label}>
      <Icon
        aria-hidden="true"
        class={classMerge("size-4", ok() ? "text-success" : props.tone === "danger" ? "text-danger" : "text-warning")}
        path={ok() ? mdiCheckCircleOutline : mdiAlertCircleOutline}
      />
      <span class="sr-only">{props.label}</span>
    </span>
  )
}

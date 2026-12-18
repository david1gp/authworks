import { mdiAlertCircleOutline } from "@adaptive-ds/mdi/mdiAlertCircleOutline.js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { ProductionErrorDetail } from "./ProductionErrorDetail.js"
import type { ProductionErrorDetailValue } from "./productionErrorDetailValueSchema.js"

/**
 * Inline danger notice for a refused action inside a dialog or beside a page: the message, the error code and the
 * copyable request id. Same frame as `AuthenticatedNotice` with the danger tone.
 */
export function ProductionErrorNotice(props: { readonly class?: string; readonly detail: ProductionErrorDetailValue }) {
  return (
    <div
      class={classMerge(
        "flex items-start gap-2.5 rounded-control border border-danger/35 bg-danger-soft px-3.5 py-3 text-sm text-danger",
        props.class,
      )}
      role="alert"
    >
      <Icon aria-hidden="true" class="mt-0.5 size-4.5" path={mdiAlertCircleOutline} />
      <ProductionErrorDetail class="min-w-0 justify-items-start text-left [&>p]:text-current" detail={props.detail} />
    </div>
  )
}

import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"

/** A refused action shown inline, with its message, code, and copyable request id. */
export function ImpersonationAdminRefusalNotice(props: { readonly detail: ProductionErrorDetailValue }) {
  return (
    <div class="rounded-panel border border-line bg-danger-soft px-4 py-3">
      <ProductionErrorDetail detail={props.detail} />
    </div>
  )
}

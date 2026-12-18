import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { accountViewBoundaryStateGet } from "./accountViewBoundaryStateGet.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

export function accountDeleteViewStateCreate(props: {
  readonly confirmation: string
  readonly email: string
  readonly errorDetail?: ProductionErrorDetailValue
  readonly status: AccountViewStatus
}) {
  return {
    boundary: () => accountViewBoundaryStateGet(props.status, props.errorDetail),
    /** The submit handler only deletes when the typed text equals the account email exactly; the button mirrors it. */
    confirmationMatches: () => props.email.length > 0 && props.confirmation === props.email,
  }
}

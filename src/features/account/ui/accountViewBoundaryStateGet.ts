import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

/**
 * Maps a profile, password, or deletion status onto the shared boundary state. `success` keeps the
 * form mounted so the page can announce the saved change next to the controls that produced it.
 */
export function accountViewBoundaryStateGet(
  status: AccountViewStatus,
  errorDetail?: ProductionErrorDetailValue,
): {
  readonly detail?: string
  readonly errorDetail?: ProductionErrorDetailValue
  readonly state: "empty" | "error" | "inaccessible" | "loading" | "ready"
  readonly title?: string
} {
  if (status === "loading") return { state: "loading" }
  if (status === "expired")
    return { detail: errorDetail?.message, state: "inaccessible", title: messageTranslate("account.sessionExpired") }
  if (status === "error") return { detail: errorDetail?.message, errorDetail, state: "error" }
  return { state: "ready" }
}

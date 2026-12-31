import type { AdminViewStatus } from "./adminViewStatusSchema.js"

type AdminPanelState = "empty" | "error" | "inaccessible" | "loading"

export function adminViewStatusPanelState(status: AdminViewStatus): AdminPanelState {
  if (status === "loading") return "loading"
  if (status === "empty") return "empty"
  if (status === "permission-denied" || status === "expired") return "inaccessible"
  return "error"
}

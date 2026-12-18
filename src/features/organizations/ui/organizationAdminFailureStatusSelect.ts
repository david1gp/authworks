import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"

type OrganizationAdminFailure = { readonly code?: string; readonly statusCode?: number }

/** Maps a coded API failure onto the administration status a page should present. */
export function organizationAdminFailureStatusSelect(failure: OrganizationAdminFailure): OrganizationAdminStatus {
  if (productionStepUpRefusalIs(failure)) return "assurance-required"
  if (failure.statusCode === 401 || failure.statusCode === 403) return "permission-denied"
  return "error"
}

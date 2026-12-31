import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"

type OrganizationAdminFailure = { readonly code?: string; readonly statusCode?: number }

export function organizationAdminFailureStatusSelect(failure: OrganizationAdminFailure): OrganizationAdminStatus {
  if (productionStepUpRefusalIs(failure)) return "assurance-required"
  if (failure.statusCode === 401 || failure.statusCode === 403) return "permission-denied"
  return "error"
}

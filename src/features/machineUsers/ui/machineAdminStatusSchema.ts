import * as v from "valibot"

export const machineAdminStatusSchema = v.picklist([
  "loading",
  "ready",
  "empty",
  "error",
  "permission-denied",
  "assurance-required",
  "cross-tenant",
  "expired",
])

export type MachineAdminStatus = v.InferOutput<typeof machineAdminStatusSchema>

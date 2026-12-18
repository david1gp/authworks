import * as v from "valibot"

export const projectAdminStatusSchema = v.picklist([
  "loading",
  "ready",
  "empty",
  "error",
  "permission-denied",
  "cross-tenant",
  "expired",
])

export type ProjectAdminStatus = v.InferOutput<typeof projectAdminStatusSchema>

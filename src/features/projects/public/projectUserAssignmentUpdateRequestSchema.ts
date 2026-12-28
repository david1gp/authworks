import * as v from "valibot"
import { projectUserAssignmentRoleKeysSchema } from "./projectUserAssignmentRoleKeysSchema.js"

export const projectUserAssignmentUpdateRequestSchema = v.strictObject({
  roleKeys: v.optional(projectUserAssignmentRoleKeysSchema),
  /**
   * The role keys the caller last read, in any order. The update is refused with `projects.conflict` when the
   * assignment holds others. Only allowed together with `roleKeys`.
   */
  expectedRoleKeys: v.optional(projectUserAssignmentRoleKeysSchema),
})

export type ProjectUserAssignmentUpdateRequest = v.InferOutput<typeof projectUserAssignmentUpdateRequestSchema>

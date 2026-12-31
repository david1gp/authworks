import * as v from "valibot"
import { projectRoleSchema } from "./projectRoleSchema.js"
import { projectSchema } from "./projectSchema.js"

export const projectListItemSchema = v.strictObject({
  ...projectSchema.entries,
  applicationCount: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  roleCount: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  roles: v.optional(v.array(projectRoleSchema)),
  rolesNextPageToken: v.optional(v.pipe(v.string(), v.minLength(1))),
})

export type ProjectListItem = v.InferOutput<typeof projectListItemSchema>

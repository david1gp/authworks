import * as v from "valibot"
import { projectResourceIdSchema } from "../../projects/public/projectResourceIdSchema.js"
import { userResourceIdSchema } from "../../users/public/userResourceIdSchema.js"

const sourceIdSchema = v.pipe(v.string(), v.minLength(1), v.maxLength(200))

/** ZITADEL ID to Authworks ID, for the records whose IDs differ between the two systems. */
export const zitadelProjectRolesMappingSchema = v.strictObject({
  projects: v.optional(v.record(sourceIdSchema, projectResourceIdSchema), {}),
  users: v.optional(v.record(sourceIdSchema, userResourceIdSchema), {}),
})

export type ZitadelProjectRolesMapping = v.InferOutput<typeof zitadelProjectRolesMappingSchema>

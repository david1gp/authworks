import * as v from "valibot"
import { projectResourceIdSchema } from "./projectResourceIdSchema.js"
import { projectRoleSchema } from "./projectRoleSchema.js"

export const projectRoleListManyItemSchema = v.strictObject({
  items: v.array(projectRoleSchema),
  nextPageToken: v.optional(v.pipe(v.string(), v.minLength(1))),
  projectId: projectResourceIdSchema,
})

export const projectRoleListManyResponseSchema = v.strictObject({
  items: v.array(projectRoleListManyItemSchema),
})

export type ProjectRoleListManyItem = v.InferOutput<typeof projectRoleListManyItemSchema>
export type ProjectRoleListManyResponse = v.InferOutput<typeof projectRoleListManyResponseSchema>

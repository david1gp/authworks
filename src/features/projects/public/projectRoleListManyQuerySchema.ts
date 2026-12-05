import * as v from "valibot"
import { projectResourceIdSchema } from "./projectResourceIdSchema.js"

/** Project ids for one bulk role read, sent as a comma-separated `projectIds` query parameter. */
export const projectRoleListManyQuerySchema = v.pipe(v.array(projectResourceIdSchema), v.minLength(1), v.maxLength(100))

export type ProjectRoleListManyQuery = v.InferOutput<typeof projectRoleListManyQuerySchema>

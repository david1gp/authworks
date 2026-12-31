import * as v from "valibot"
import { teamSchema } from "./teamSchema.js"

export const teamListResponseSchema = v.strictObject({
  items: v.array(teamSchema),
  nextPageToken: v.optional(v.pipe(v.string(), v.minLength(1))),
  unassignedCount: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
})

export type TeamListResponse = v.InferOutput<typeof teamListResponseSchema>

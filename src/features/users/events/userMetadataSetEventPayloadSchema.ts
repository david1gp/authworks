import * as v from "valibot"

export const userMetadataSetEventPayloadSchema = v.strictObject({
  key: v.string(),
  userId: v.string(),
  version: v.pipe(v.number(), v.integer(), v.minValue(1)),
})

export type UserMetadataSetEventPayload = v.InferOutput<typeof userMetadataSetEventPayloadSchema>

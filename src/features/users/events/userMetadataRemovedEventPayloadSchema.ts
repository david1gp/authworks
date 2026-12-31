import * as v from "valibot"

export const userMetadataRemovedEventPayloadSchema = v.strictObject({
  key: v.string(),
  userId: v.string(),
})

export type UserMetadataRemovedEventPayload = v.InferOutput<typeof userMetadataRemovedEventPayloadSchema>

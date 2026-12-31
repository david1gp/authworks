import * as v from "valibot"

export const organizationMetadataSetEventPayloadSchema = v.strictObject({
  key: v.string(),
  organizationId: v.string(),
  version: v.pipe(v.number(), v.integer(), v.minValue(1)),
})

export type OrganizationMetadataSetEventPayload = v.InferOutput<typeof organizationMetadataSetEventPayloadSchema>

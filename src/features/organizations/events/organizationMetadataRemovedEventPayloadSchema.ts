import * as v from "valibot"

export const organizationMetadataRemovedEventPayloadSchema = v.strictObject({
  key: v.string(),
  organizationId: v.string(),
})

export type OrganizationMetadataRemovedEventPayload = v.InferOutput<
  typeof organizationMetadataRemovedEventPayloadSchema
>

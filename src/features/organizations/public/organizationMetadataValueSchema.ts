import * as v from "valibot"

export const organizationMetadataValueSchema = v.pipe(v.string(), v.maxLength(4096))

export type OrganizationMetadataValue = v.InferOutput<typeof organizationMetadataValueSchema>

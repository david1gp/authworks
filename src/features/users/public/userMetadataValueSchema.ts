import * as v from "valibot"

export const userMetadataValueSchema = v.pipe(v.string(), v.maxLength(4096))

export type UserMetadataValue = v.InferOutput<typeof userMetadataValueSchema>

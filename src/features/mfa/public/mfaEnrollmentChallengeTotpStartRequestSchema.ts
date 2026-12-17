import * as v from "valibot"

export const mfaEnrollmentChallengeTotpStartRequestSchema = v.strictObject({
  label: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(128))),
  token: v.pipe(v.string(), v.minLength(43)),
})

export type MfaEnrollmentChallengeTotpStartRequest = v.InferOutput<typeof mfaEnrollmentChallengeTotpStartRequestSchema>

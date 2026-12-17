import * as v from "valibot"

export const mfaEnrollmentChallengeTotpConfirmRequestSchema = v.strictObject({
  code: v.pipe(v.string(), v.regex(/^\d{6}$/)),
  enrollmentId: v.pipe(v.string(), v.minLength(1)),
  token: v.pipe(v.string(), v.minLength(43)),
})

export type MfaEnrollmentChallengeTotpConfirmRequest = v.InferOutput<
  typeof mfaEnrollmentChallengeTotpConfirmRequestSchema
>

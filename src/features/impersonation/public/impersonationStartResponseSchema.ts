import * as v from "valibot"
import type { SessionCredentialResponse } from "../../sessions/public/sessionCredentialResponseSchema.js"
import { sessionSchema } from "../../sessions/public/sessionSchema.js"

export const impersonationStartResponseSchema = v.strictObject({
  session: sessionSchema,
  token: v.optional(v.pipe(v.string(), v.minLength(1))),
})

export type ImpersonationStartResponse = Omit<SessionCredentialResponse, "token"> & { readonly token?: string }

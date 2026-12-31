import * as v from "valibot"

export const oidcInteractionSignInSchema = v.strictObject({
  sign_in_required: v.boolean(),
})

export type OidcInteractionSignIn = v.InferOutput<typeof oidcInteractionSignInSchema>

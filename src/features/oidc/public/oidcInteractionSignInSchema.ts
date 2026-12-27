import * as v from "valibot"

/**
 * Answer of `/oauth2/interaction/sign-in`, kept apart from the interaction details so that pages loaded before a
 * deployment or rollback keep accepting those.
 */
export const oidcInteractionSignInSchema = v.strictObject({
  /** The signed-in session does not satisfy this request; only a new sign-in completes it. */
  sign_in_required: v.boolean(),
})

export type OidcInteractionSignIn = v.InferOutput<typeof oidcInteractionSignInSchema>

/**
 * A refusal that asks for a stronger, more recent sign-in. Pages that have a step-up screen present it for this
 * refusal instead of an inline notice, because the fix is a new sign-in rather than a retry of the action.
 */
export function productionStepUpRefusalIs(failure: { readonly code?: string }): boolean {
  return (
    failure.code === "sessions.assurance-required" ||
    failure.code === "organizations.assurance-required" ||
    failure.code === "authorization.insufficient-assurance"
  )
}

import { loginReturnPathSelect } from "./loginReturnPathSelect.js"

/**
 * Builds the authorization-endpoint URL that resumes an OIDC interaction after sign-in.
 * `return_to` is forwarded only when the login URL carried one (the server's own redirect to
 * sign-in always does, and the server requires it to equal the interaction's resume path).
 * Without it, the server resumes from the stored interaction, so no default destination such as
 * `/account` is ever invented for it.
 */
export function loginInteractionResumeUrlCreate(handle: string, returnTo: string | null | undefined): string {
  const base = `/oauth2/authorize?interaction=${encodeURIComponent(handle)}`
  if (returnTo === null || returnTo === undefined || returnTo.length === 0) return base
  return `${base}&return_to=${encodeURIComponent(loginReturnPathSelect(returnTo, "/account"))}`
}

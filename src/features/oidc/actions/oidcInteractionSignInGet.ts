import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { sessionAuthenticate } from "../../sessions/actions/sessionAuthenticate.js"
import { oidcErrorCreate as resultErrorCreate } from "../errors/oidcErrorCreate.js"
import type { OidcInteractionSignIn } from "../public/oidcInteractionSignInSchema.js"
import { oidcAuthorizationAuthenticationCheck } from "./oidcAuthorizationAuthenticationCheck.js"
import { oidcAuthorizationInteractionResolve } from "./oidcAuthorizationInteractionResolve.js"
import { oidcInteractionDetailsGet } from "./oidcInteractionDetailsGet.js"

/**
 * Tells the login page whether the running request needs a new sign-in. It answers only where the interaction
 * details would, so the same session and interaction cookie are required.
 */
export function oidcInteractionSignInGet(
  options: Parameters<typeof oidcInteractionDetailsGet>[0],
): Result<OidcInteractionSignIn> {
  const op = "oidcInteractionSignInGet"
  const details = oidcInteractionDetailsGet(options)
  if (!details.success) return details
  const authenticated = sessionAuthenticate({
    database: options.database,
    realmId: options.realmId,
    token: options.sessionToken,
  })
  if (!authenticated.success) return resultErrorCreate(op, "Session authorization is required.")
  const interaction = oidcAuthorizationInteractionResolve(options)
  if (!interaction.success) return interaction
  // A request already waiting for consent has passed the check.
  if (interaction.data.interaction.authorizationRequestId !== null) return resultCreate({ sign_in_required: false })
  // The same check the resumed request runs.
  const authentication = oidcAuthorizationAuthenticationCheck({
    database: options.database,
    executor: options.database.db,
    input: interaction.data.input,
    now: options.database.runtime.now(),
    organizationId:
      authenticated.data.actor.organizationId ??
      authenticated.data.session.impersonationOrganizationId ??
      authenticated.data.session.organizationId,
    realmId: options.realmId,
    requestedAt: interaction.data.interaction.createdAt,
    session: authenticated.data.session,
    userId: authenticated.data.actor.actorId,
  })
  if (!authentication.success) return authentication
  return resultCreate({
    sign_in_required: authentication.data === "login_required" || authentication.data === "multi_factor_possible",
  })
}

import type { ResultErr } from "#result"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { ExternalIdentityCallbackFailure } from "./externalIdentityCallbackFailureSchema.js"

/**
 * A failed provider exchange that carries its real cause for the server-side failure record.
 * `externalIdentityCallback` replaces these results with a generic one before they leave the server.
 */
export function externalIdentityProviderFailureCreate(
  errorMessage: string,
  code: string,
  failure: ExternalIdentityCallbackFailure,
): ResultErr {
  return resultErrorCodedCreate("externalIdentityProviderCallback", errorMessage, code, { failure })
}

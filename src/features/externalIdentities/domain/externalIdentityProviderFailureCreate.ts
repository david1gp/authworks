import type { ResultErr } from "#result"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { ExternalIdentityCallbackFailure } from "./externalIdentityCallbackFailureSchema.js"

export function externalIdentityProviderFailureCreate(
  errorMessage: string,
  code: string,
  failure: ExternalIdentityCallbackFailure,
): ResultErr {
  return resultErrorCodedCreate("externalIdentityProviderCallback", errorMessage, code, { failure })
}

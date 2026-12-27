import * as v from "valibot"
import type { ResultErr } from "#result"
import { resultErrorDetailsParse } from "../../../platform/errors/resultErrorDetailsParse.js"
import {
  type ExternalIdentityCallbackFailure,
  externalIdentityCallbackFailureSchema,
} from "./externalIdentityCallbackFailureSchema.js"

/** Reads the cause of a failed provider exchange; ports that report none yield a generic reason. */
export function externalIdentityProviderFailureRead(result: ResultErr): ExternalIdentityCallbackFailure {
  const failure = v.safeParse(externalIdentityCallbackFailureSchema, resultErrorDetailsParse(result)?.failure)
  return failure.success ? failure.output : { reason: "provider_exchange_failed", step: "token_exchange" }
}

import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { mfaLoginMultiFactorPossible } from "../../mfa/server/mfaLoginMultiFactorPossible.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import { oidcAuthorizationPromptValidate } from "../domain/oidcAuthorizationPromptValidate.js"
import type { OidcAuthorizationRequest } from "../public/oidcAuthorizationRequestSchema.js"

type OidcAuthorizationAuthenticationCheckOptions = {
  readonly database: StorageDatabase
  readonly executor: StorageExecutor
  readonly input: OidcAuthorizationRequest
  readonly now: number
  readonly organizationId?: string
  readonly realmId: string
  readonly requestedAt?: number
  readonly session: Session
  readonly userId: string
}

export type OidcAuthorizationAuthenticationState =
  "satisfied" | "login_required" | "multi_factor_possible" | "multi_factor_unavailable"

export function oidcAuthorizationAuthenticationCheck(
  options: OidcAuthorizationAuthenticationCheckOptions,
): Result<OidcAuthorizationAuthenticationState> {
  const prompt = oidcAuthorizationPromptValidate({
    ...(options.input.max_age === undefined ? {} : { max_age: options.input.max_age }),
    ...(options.input.prompt === undefined ? {} : { prompt: options.input.prompt }),
  })
  if (!prompt.success) return prompt
  const fresh =
    options.requestedAt !== undefined &&
    options.session.createdAt > options.requestedAt &&
    options.session.authenticationMethod !== "impersonation"
  const { maxAge, prompts } = prompt.data
  const reauthentication =
    prompts.includes("login") ||
    prompts.includes("select_account") ||
    (maxAge !== undefined && (maxAge === 0 || options.session.createdAt < options.now - maxAge * 1_000))
  if (reauthentication && !fresh) return resultCreate("login_required")

  const acrValues = options.input.acr_values?.split(" ") ?? []
  if (
    !acrValues.includes("multi_factor") ||
    acrValues.includes("authenticated") ||
    options.session.assurance === "multi_factor"
  )
    return resultCreate("satisfied")
  if (fresh) return resultCreate("multi_factor_unavailable")
  const possible = mfaLoginMultiFactorPossible({
    database: options.database,
    executor: options.executor,
    organizationId: options.organizationId,
    realmId: options.realmId,
    userId: options.userId,
  })
  if (!possible.success) return possible
  return resultCreate(possible.data ? "multi_factor_possible" : "multi_factor_unavailable")
}

import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { realmGet } from "../../realms/actions/realmGet.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { oidcRedirectUriMatches } from "../domain/oidcRedirectUriMatches.js"
import { oidcErrorCreate as resultErrorCreate } from "../errors/oidcErrorCreate.js"
import { oidcRepositoryCreate } from "../persistence/oidcRepositoryCreate.js"
import type { OidcAuthorizationRequest } from "../public/oidcAuthorizationRequestSchema.js"
import { oidcClientContextValidate } from "../server/oidcClientContextValidate.js"

type OidcAuthorizationRedirectUriResolveOptions = {
  readonly database: StorageDatabase
  readonly input: OidcAuthorizationRequest
  readonly realmId: string
}

/** Returns the request's redirect URI only when it is registered for an active client, for error responses. */
export function oidcAuthorizationRedirectUriResolve(
  options: OidcAuthorizationRedirectUriResolveOptions,
): Result<string> {
  const op = "oidcAuthorizationRequestAuthorize"
  const realm = realmGet({ context: realmSystemContextCreate(), database: options.database, realmId: options.realmId })
  if (!realm.success) return realm
  if (realm.data.realm.status !== "active") return resultErrorCreate(op, "The realm is not active.")
  const client = oidcRepositoryCreate(options.database.db).clientGet(options.realmId, options.input.client_id)
  if (!client.success) return client
  if (client.data === null || client.data.status !== "active")
    return resultErrorCreate(op, "The OIDC client was not found.")
  const clientContext = oidcClientContextValidate({
    applicationId: client.data.applicationId,
    executor: options.database.db,
    projectId: client.data.projectId,
    realmId: options.realmId,
  })
  if (!clientContext.success) return resultErrorCreate(op, "The OIDC authorization request is invalid.")
  let registered: unknown
  try {
    registered = JSON.parse(client.data.redirectUris)
  } catch (_error) {
    return resultErrorCreate(op, "The OIDC client configuration is invalid.")
  }
  const redirectUris = v.safeParse(v.array(v.string()), registered)
  if (!redirectUris.success) return resultErrorCreate(op, "The OIDC client configuration is invalid.")
  if (!oidcRedirectUriMatches(options.input.redirect_uri, redirectUris.output).success)
    return resultErrorCreate(op, "The redirect URI is not registered.")
  return resultCreate(options.input.redirect_uri)
}

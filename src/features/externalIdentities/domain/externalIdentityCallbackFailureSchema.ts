import * as v from "valibot"
import { externalIdentityOAuthErrorCodes } from "./externalIdentityOAuthErrorCodes.js"

/**
 * Why an external identity callback failed, as recorded on the server. Every field is a fixed
 * vocabulary or a number, so no provider- or user-controlled text can reach logs or events.
 */
export const externalIdentityCallbackFailureSchema = v.strictObject({
  providerError: v.optional(v.picklist([...externalIdentityOAuthErrorCodes, "unknown"])),
  providerStatus: v.optional(v.pipe(v.number(), v.integer(), v.minValue(100), v.maxValue(599))),
  reason: v.picklist([
    "account_creation_disabled",
    "account_write_failed",
    "apple_user_invalid",
    "callback_invalid",
    "claims_invalid",
    "discovery_failed",
    "email_not_verified",
    "email_taken",
    "id_token_invalid",
    "interaction_invalid",
    "jwks_unavailable",
    "link_confirmation_failed",
    "login_context_invalid",
    "policy_rejected",
    "provider_changed",
    "provider_denied",
    "provider_disabled",
    "provider_exchange_failed",
    "provider_missing",
    "provider_scopes_invalid",
    "provider_unsupported",
    "secret_unusable",
    "session_failed",
    "sign_in_failed",
    "tenant_mismatch",
    "token_exchange_rejected",
    "token_exchange_timeout",
    "token_exchange_unreachable",
    "token_response_invalid",
    "transaction_consumed",
    "transaction_expired",
    "transaction_mismatch",
    "transaction_missing",
    "transaction_read_failed",
    "user_inactive",
    "userinfo_invalid",
    "userinfo_rejected",
    "userinfo_timeout",
    "userinfo_unreachable",
  ]),
  step: v.picklist([
    "authorization",
    "claims",
    "discovery",
    "id_token",
    "link_confirmation",
    "policy",
    "provider",
    "request",
    "secret",
    "sign_in",
    "token_exchange",
    "transaction",
    "userinfo",
  ]),
})

export type ExternalIdentityCallbackFailure = v.InferOutput<typeof externalIdentityCallbackFailureSchema>

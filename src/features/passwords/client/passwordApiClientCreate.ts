import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { httpApiClientRequest } from "../../../platform/http/httpApiClientRequest.js"
import { Secret } from "../../../platform/secrets/Secret.js"
import { sessionBrowserRequest } from "../../sessions/client/sessionBrowserRequest.js"
import { type PasswordChangeRequest, passwordChangeRequestSchema } from "../public/passwordChangeRequestSchema.js"
import { type PasswordChangeResponse, passwordChangeResponseSchema } from "../public/passwordChangeResponseSchema.js"
import {
  type PasswordCredentialReplaceRequest,
  passwordCredentialReplaceRequestSchema,
} from "../public/passwordCredentialReplaceRequestSchema.js"
import {
  type PasswordCredentialReplaceResponse,
  passwordCredentialReplaceResponseSchema,
} from "../public/passwordCredentialReplaceResponseSchema.js"
import {
  type PasswordEmailVerificationRequest,
  passwordEmailVerificationRequestSchema,
} from "../public/passwordEmailVerificationRequestSchema.js"
import {
  type PasswordEmailVerificationResponse,
  passwordEmailVerificationResponseSchema,
} from "../public/passwordEmailVerificationResponseSchema.js"
import { type PasswordLoginRequest, passwordLoginRequestSchema } from "../public/passwordLoginRequestSchema.js"
import { type PasswordLoginResponse, passwordLoginResponseSchema } from "../public/passwordLoginResponseSchema.js"
import { type PasswordMeChangeRequest, passwordMeChangeRequestSchema } from "../public/passwordMeChangeRequestSchema.js"
import {
  type PasswordMeChangeResponse,
  passwordMeChangeResponseSchema,
} from "../public/passwordMeChangeResponseSchema.js"
import { type PasswordPolicyResponse, passwordPolicyResponseSchema } from "../public/passwordPolicyResponseSchema.js"
import {
  type PasswordPolicySetRequest,
  passwordPolicySetRequestSchema,
} from "../public/passwordPolicySetRequestSchema.js"
import {
  type PasswordRecoveryCompleteRequest,
  passwordRecoveryCompleteRequestSchema,
} from "../public/passwordRecoveryCompleteRequestSchema.js"
import {
  type PasswordRecoveryCompleteResponse,
  passwordRecoveryCompleteResponseSchema,
} from "../public/passwordRecoveryCompleteResponseSchema.js"
import { type PasswordRecoveryRequest, passwordRecoveryRequestSchema } from "../public/passwordRecoveryRequestSchema.js"
import {
  type PasswordRecoveryResponse,
  passwordRecoveryResponseSchema,
} from "../public/passwordRecoveryResponseSchema.js"
import {
  type PasswordRegistrationRequest,
  passwordRegistrationRequestSchema,
} from "../public/passwordRegistrationRequestSchema.js"
import {
  type PasswordRegistrationResponse,
  passwordRegistrationResponseSchema,
} from "../public/passwordRegistrationResponseSchema.js"
import { type PasswordSetRequest, passwordSetRequestSchema } from "../public/passwordSetRequestSchema.js"
import {
  type PasswordWhatsappVerificationRequest,
  passwordWhatsappVerificationRequestSchema,
} from "../public/passwordWhatsappVerificationRequestSchema.js"
import {
  type PasswordWhatsappVerificationResponse,
  passwordWhatsappVerificationResponseSchema,
} from "../public/passwordWhatsappVerificationResponseSchema.js"

type PasswordApiFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

type PasswordApiClientCreateOptions = {
  readonly baseUrl: string
  readonly csrfToken?: string
  readonly fetch?: PasswordApiFetch
  readonly systemToken?: Secret | string
  readonly token?: Secret | string
}

export function passwordApiClientCreate(options: PasswordApiClientCreateOptions) {
  const systemRequestToken = "systemToken" in options ? options.systemToken : options.token
  const tokenFallback = Symbol("tokenFallback")
  const tokenNoFallback = Symbol("tokenNoFallback")
  const request = <T>(
    path: string,
    init: RequestInit,
    schema: v.GenericSchema<T>,
    token: Secret | string | undefined | typeof tokenFallback | typeof tokenNoFallback = tokenFallback,
  ): Promise<Result<T>> =>
    httpApiClientRequest({
      baseUrl: options.baseUrl,
      fetch: options.fetch,
      init,
      op: "passwordApiClientRequest",
      path,
      schema,
      token: token === tokenFallback ? options.token : token === tokenNoFallback ? undefined : token,
    })

  const jsonRequest = (input: unknown): RequestInit => ({ body: JSON.stringify(input), method: "POST" })
  const patchRequest = (input: unknown): RequestInit => ({ body: JSON.stringify(input), method: "PATCH" })
  const browserRequest = (init: RequestInit): RequestInit => {
    const headers = new Headers(init.headers)
    if (options.csrfToken !== undefined) headers.set("x-csrf-token", options.csrfToken)
    return { ...init, credentials: "same-origin", headers }
  }
  const parsedRequest = <T>(schema: v.GenericSchema<T>, input: unknown, errorMessage: string) => {
    const parsed = v.safeParse(schema, input)
    if (!parsed.success) return resultErrorCreate("passwordApiClientCreate", errorMessage, "passwords.invalid")
    return resultCreate(parsed.output)
  }

  return {
    passwordUserTenantSet(
      realmId: string,
      userId: string,
      input: PasswordSetRequest,
    ): Promise<Result<PasswordCredentialReplaceResponse>> {
      const parsed = parsedRequest(passwordSetRequestSchema, input, "The password set request is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return sessionBrowserRequest({
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        init: { body: JSON.stringify(parsed.data), method: "PUT" },
        op: "passwordUserTenantSet",
        path: `/realms/${encodeURIComponent(realmId)}/users/${encodeURIComponent(userId)}/password`,
        realmId,
        schema: passwordCredentialReplaceResponseSchema,
      })
    },
    passwordCredentialReplace(
      realmId: string,
      userId: string,
      input: PasswordCredentialReplaceRequest,
    ): Promise<Result<PasswordCredentialReplaceResponse>> {
      const parsed = parsedRequest(
        passwordCredentialReplaceRequestSchema,
        input,
        "The password replacement request is invalid.",
      )
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/system/realms/${encodeURIComponent(realmId)}/users/${encodeURIComponent(userId)}/password`,
        jsonRequest(parsed.data),
        passwordCredentialReplaceResponseSchema,
        systemRequestToken ?? tokenNoFallback,
      )
    },
    passwordRegister(
      realmId: string,
      input: PasswordRegistrationRequest,
    ): Promise<Result<PasswordRegistrationResponse>> {
      const parsed = parsedRequest(passwordRegistrationRequestSchema, input, "The registration request is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/register`,
        jsonRequest(parsed.data),
        passwordRegistrationResponseSchema,
      )
    },
    passwordLogin(realmId: string, input: PasswordLoginRequest): Promise<Result<PasswordLoginResponse>> {
      const parsed = parsedRequest(passwordLoginRequestSchema, input, "The credentials are invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/login`,
        jsonRequest(parsed.data),
        passwordLoginResponseSchema,
      )
    },
    passwordWhatsappVerify(
      realmId: string,
      input: PasswordWhatsappVerificationRequest,
    ): Promise<Result<PasswordWhatsappVerificationResponse>> {
      const parsed = parsedRequest(
        passwordWhatsappVerificationRequestSchema,
        input,
        "The WhatsApp verification code is invalid.",
      )
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/verify-whatsapp`,
        jsonRequest(parsed.data),
        passwordWhatsappVerificationResponseSchema,
      )
    },
    passwordEmailVerify(
      realmId: string,
      input: PasswordEmailVerificationRequest,
    ): Promise<Result<PasswordEmailVerificationResponse>> {
      const parsed = parsedRequest(passwordEmailVerificationRequestSchema, input, "The verification token is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/verify-email`,
        jsonRequest(parsed.data),
        passwordEmailVerificationResponseSchema,
      )
    },
    passwordRecoveryRequest(
      realmId: string,
      input: PasswordRecoveryRequest,
    ): Promise<Result<PasswordRecoveryResponse>> {
      const parsed = parsedRequest(passwordRecoveryRequestSchema, input, "The recovery request is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/recovery/request`,
        jsonRequest(parsed.data),
        passwordRecoveryResponseSchema,
      )
    },
    passwordRecoveryComplete(
      realmId: string,
      input: PasswordRecoveryCompleteRequest,
    ): Promise<Result<PasswordRecoveryCompleteResponse>> {
      const parsed = parsedRequest(passwordRecoveryCompleteRequestSchema, input, "The recovery token is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password/recovery/complete`,
        jsonRequest(parsed.data),
        passwordRecoveryCompleteResponseSchema,
      )
    },
    passwordChange(
      realmId: string,
      userId: string,
      input: PasswordChangeRequest,
    ): Promise<Result<PasswordChangeResponse>> {
      const parsed = parsedRequest(passwordChangeRequestSchema, input, "The password change request is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/users/${encodeURIComponent(userId)}/password`,
        jsonRequest(parsed.data),
        passwordChangeResponseSchema,
      )
    },
    passwordMeChange(realmId: string, input: PasswordMeChangeRequest): Promise<Result<PasswordMeChangeResponse>> {
      const parsed = parsedRequest(passwordMeChangeRequestSchema, input, "The password change request is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      if (options.token !== undefined)
        return request(
          `/realms/${encodeURIComponent(realmId)}/me/password`,
          jsonRequest(parsed.data),
          passwordMeChangeResponseSchema,
        )
      return sessionBrowserRequest({
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        init: jsonRequest(parsed.data),
        op: "passwordMeChange",
        path: `/realms/${encodeURIComponent(realmId)}/me/password`,
        realmId,
        schema: passwordMeChangeResponseSchema,
      })
    },
    /**
     * The anonymous tenant read of the realm password policy, the same one the hosted register page uses. It
     * deliberately omits cookies: with a session cookie the endpoint becomes the realm-administrator read, which
     * answers 403 to an ordinary member, so the account page would silently fall back to the default rules.
     */
    passwordPolicyGet(realmId: string): Promise<Result<PasswordPolicyResponse>> {
      return request(
        `/realms/${encodeURIComponent(realmId)}/password-policy`,
        { credentials: "omit", method: "GET" },
        passwordPolicyResponseSchema,
      )
    },
    passwordPolicySystemGet(realmId: string): Promise<Result<PasswordPolicyResponse>> {
      return request(
        `/system/realms/${encodeURIComponent(realmId)}/password-policy`,
        { method: "GET" },
        passwordPolicyResponseSchema,
        systemRequestToken ?? tokenNoFallback,
      )
    },
    passwordPolicyTenantGet(realmId: string): Promise<Result<PasswordPolicyResponse>> {
      return request(
        `/realms/${encodeURIComponent(realmId)}/password-policy`,
        browserRequest({ method: "GET" }),
        passwordPolicyResponseSchema,
      )
    },
    passwordOrgPolicyTenantGet(realmId: string, organizationId: string): Promise<Result<PasswordPolicyResponse>> {
      return request(
        `/realms/${encodeURIComponent(realmId)}/organizations/${encodeURIComponent(organizationId)}/password-policy`,
        browserRequest({ method: "GET" }),
        passwordPolicyResponseSchema,
      )
    },
    passwordOrgPolicyTenantSet(
      realmId: string,
      organizationId: string,
      input: PasswordPolicySetRequest,
    ): Promise<Result<PasswordPolicyResponse>> {
      const parsed = parsedRequest(passwordPolicySetRequestSchema, input, "The password policy is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/organizations/${encodeURIComponent(organizationId)}/password-policy`,
        browserRequest(patchRequest(parsed.data)),
        passwordPolicyResponseSchema,
      )
    },
    passwordOrgPolicyGet(realmId: string, organizationId: string): Promise<Result<PasswordPolicyResponse>> {
      return request(
        `/realms/${encodeURIComponent(realmId)}/organizations/${encodeURIComponent(organizationId)}/password-policy`,
        { method: "GET" },
        passwordPolicyResponseSchema,
      )
    },
    passwordOrgPolicySet(
      realmId: string,
      organizationId: string,
      input: PasswordPolicySetRequest,
    ): Promise<Result<PasswordPolicyResponse>> {
      const parsed = parsedRequest(passwordPolicySetRequestSchema, input, "The password policy is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/organizations/${encodeURIComponent(organizationId)}/password-policy`,
        patchRequest(parsed.data),
        passwordPolicyResponseSchema,
      )
    },
    passwordPolicyTenantSet(realmId: string, input: PasswordPolicySetRequest): Promise<Result<PasswordPolicyResponse>> {
      const parsed = parsedRequest(passwordPolicySetRequestSchema, input, "The password policy is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/realms/${encodeURIComponent(realmId)}/password-policy`,
        browserRequest(patchRequest(parsed.data)),
        passwordPolicyResponseSchema,
      )
    },
    passwordPolicySet(realmId: string, input: PasswordPolicySetRequest): Promise<Result<PasswordPolicyResponse>> {
      const parsed = parsedRequest(passwordPolicySetRequestSchema, input, "The password policy is invalid.")
      if (!parsed.success) return Promise.resolve(parsed)
      return request(
        `/system/realms/${encodeURIComponent(realmId)}/password-policy`,
        patchRequest(parsed.data),
        passwordPolicyResponseSchema,
        systemRequestToken ?? tokenNoFallback,
      )
    },
  }
}

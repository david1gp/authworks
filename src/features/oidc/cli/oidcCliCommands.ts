import { type ApplicationContext, buildCommand, buildRouteMap } from "@stricli/core"
import { scopeIdResolve } from "../../../platform/cli/scopeIdResolve.js"
import { resultErrorCreate } from "../../../platform/errors/resultErrorCreate.js"
import type { ListQuery } from "../../../platform/http/listQuerySchema.js"
import { connectionProfileCliCentralFlags } from "../../connectionProfiles/cli/connectionProfileCliCentralFlags.js"
import { connectionProfileCliConnectionResolve } from "../../connectionProfiles/cli/connectionProfileCliConnectionResolve.js"
import { connectionProfileCliOutputRedact } from "../../connectionProfiles/cli/connectionProfileCliOutputRedact.js"
import { connectionProfileCliSystemTokenResolve } from "../../connectionProfiles/cli/connectionProfileCliSystemTokenResolve.js"
import { oidcApiClientCreate } from "../client/oidcApiClientCreate.js"
import { oidcCodelineClientEnsure } from "./oidcCodelineClientEnsure.js"
import { oidcCodelineProductionClientEnsure } from "./oidcCodelineProductionClientEnsure.js"
import { oidcCodelineProductionOrganizationIdGet } from "./oidcCodelineProductionOrganizationIdGet.js"
import { oidcCodelineProductionOrganizationIdGetExitCodeGet } from "./oidcCodelineProductionOrganizationIdGetExitCodeGet.js"
import { oidcCodelineProductionOrganizationIdGetFailureOutputCreate } from "./oidcCodelineProductionOrganizationIdGetFailureOutputCreate.js"
import { oidcCodelineProductionSecretRotate } from "./oidcCodelineProductionSecretRotate.js"
import { oidcCodelineSecretRotateExitCodeGet } from "./oidcCodelineSecretRotateExitCodeGet.js"
import { oidcCodelineSecretRotateFailureOutputCreate } from "./oidcCodelineSecretRotateFailureOutputCreate.js"
import { oidcLeoConvexProductionClientEnsure } from "./oidcLeoConvexProductionClientEnsure.js"
import { oidcMultichatDevClientEnsure } from "./oidcMultichatDevClientEnsure.js"
import { oidcMultichatDevelopmentClientEnsure } from "./oidcMultichatDevelopmentClientEnsure.js"
import { oidcMultichatDevelopmentSecretRotate } from "./oidcMultichatDevelopmentSecretRotate.js"
import { oidcMultichatProductionClientEnsure } from "./oidcMultichatProductionClientEnsure.js"
import { oidcMultichatProductionOrganizationIdGet } from "./oidcMultichatProductionOrganizationIdGet.js"
import { oidcMultichatProductionSecretRotate } from "./oidcMultichatProductionSecretRotate.js"
import { oidcProductionSigningKeyEnsure } from "./oidcProductionSigningKeyEnsure.js"
import { oidcProductionSigningKeyEnsureExitCodeGet } from "./oidcProductionSigningKeyEnsureExitCodeGet.js"
import { oidcProductionSigningKeyEnsureFailureOutputCreate } from "./oidcProductionSigningKeyEnsureFailureOutputCreate.js"
import { oidcProjectBoundaryRegistry } from "./oidcProjectBoundaryRegistry.js"
import { oidcProjectDevelopmentClientEnsure } from "./oidcProjectDevelopmentClientEnsure.js"
import { oidcProjectDevelopmentSecretRotate } from "./oidcProjectDevelopmentSecretRotate.js"
import { oidcProjectProductionClientEnsure } from "./oidcProjectProductionClientEnsure.js"
import { oidcProjectProductionSecretRotate } from "./oidcProjectProductionSecretRotate.js"

type OidcCliFlags = {
  readonly profile?: string
  readonly server?: string
  readonly systemToken?: string
  readonly token?: string
}
type OidcListCliFlags = OidcCliFlags & {
  readonly pageSize?: string
  readonly pageToken?: string
  readonly sortBy?: string
  readonly sortDirection?: "asc" | "desc"
}
type OidcRealmFlags = OidcCliFlags & { readonly realmId?: string }
type OidcListRealmFlags = OidcListCliFlags & { readonly realmId?: string }
type OidcClientFlags = OidcRealmFlags & { readonly clientId: string }
type OidcClientGetFlags = OidcClientFlags & { readonly ifModifiedSince?: string }
type OidcClientUpdateFlags = OidcClientFlags & {
  readonly accessTokenLifetimeSeconds?: number
  readonly accessTokenRoleAssertion?: boolean
  readonly additionalOrigins?: string
  readonly allowedScopes?: string
  readonly applicationId?: string
  readonly clearAccessTokenLifetimeSeconds?: boolean
  readonly clearApplicationId?: boolean
  readonly clearIdTokenLifetimeSeconds?: boolean
  readonly clearProjectId?: boolean
  readonly clearRefreshTokenAbsoluteLifetimeSeconds?: boolean
  readonly clearRefreshTokenIdleLifetimeSeconds?: boolean
  readonly devMode?: boolean
  readonly grantTypes?: string
  readonly idTokenLifetimeSeconds?: number
  readonly idTokenRoleAssertion?: boolean
  readonly idTokenUserinfoAssertion?: boolean
  readonly name?: string
  readonly noDevMode?: boolean
  readonly postLogoutRedirectUris?: string
  readonly projectId?: string
  readonly redirectUris?: string
  readonly refreshTokenAbsoluteLifetimeSeconds?: number
  readonly refreshTokenIdleLifetimeSeconds?: number
  readonly requireConsent?: boolean
  readonly responseTypes?: string
  readonly trusted?: boolean
}
type OidcConsentFlags = OidcRealmFlags & { readonly userId: string }
type OidcConsentListFlags = OidcListRealmFlags & { readonly userId: string }
type OidcCodelineClientEnsureFlags = OidcRealmFlags & {
  readonly clientId?: string
  readonly envFile?: string
  readonly name?: string
}

const oidcClientCreateCommand = buildCommand({
  async func(
    this: ApplicationContext,
    flags: OidcRealmFlags & {
      name: string
      clientType: "public" | "confidential"
      redirectUris: string
      postLogoutRedirectUris?: string
      allowedScopes?: string
      accessTokenLifetimeSeconds?: number
      accessTokenRoleAssertion?: boolean
      additionalOrigins?: string
      devMode?: boolean
      grantTypes?: string
      idTokenLifetimeSeconds?: number
      idTokenRoleAssertion?: boolean
      idTokenUserinfoAssertion?: boolean
      projectId?: string
      refreshTokenAbsoluteLifetimeSeconds?: number
      refreshTokenIdleLifetimeSeconds?: number
      responseTypes?: string
      trusted?: boolean
      requireConsent?: boolean
    },
  ) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientCreate(realmId, {
        allowedScopes: splitValues(flags.allowedScopes, ["openid"]),
        ...(flags.accessTokenLifetimeSeconds === undefined
          ? {}
          : { accessTokenLifetimeSeconds: flags.accessTokenLifetimeSeconds }),
        clientType: flags.clientType,
        name: flags.name,
        postLogoutRedirectUris: splitValues(flags.postLogoutRedirectUris, []),
        redirectUris: splitValues(flags.redirectUris, []),
        accessTokenRoleAssertion: flags.accessTokenRoleAssertion,
        additionalOrigins: splitValues(flags.additionalOrigins, []),
        ...(flags.devMode === undefined ? {} : { devMode: flags.devMode }),
        ...(flags.grantTypes === undefined
          ? {}
          : { grantTypes: splitValues(flags.grantTypes, []) as ("authorization_code" | "refresh_token")[] }),
        ...(flags.idTokenLifetimeSeconds === undefined ? {} : { idTokenLifetimeSeconds: flags.idTokenLifetimeSeconds }),
        idTokenRoleAssertion: flags.idTokenRoleAssertion,
        idTokenUserinfoAssertion: flags.idTokenUserinfoAssertion,
        ...(flags.projectId === undefined ? {} : { projectId: flags.projectId }),
        ...(flags.refreshTokenAbsoluteLifetimeSeconds === undefined
          ? {}
          : { refreshTokenAbsoluteLifetimeSeconds: flags.refreshTokenAbsoluteLifetimeSeconds }),
        ...(flags.refreshTokenIdleLifetimeSeconds === undefined
          ? {}
          : { refreshTokenIdleLifetimeSeconds: flags.refreshTokenIdleLifetimeSeconds }),
        ...(flags.responseTypes === undefined
          ? {}
          : { responseTypes: splitValues(flags.responseTypes, []) as "code"[] }),
        requireConsent: flags.requireConsent,
        trusted: flags.trusted,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      name: oidcTextFlag("Client display name"),
      clientType: {
        brief: "Client type",
        kind: "parsed",
        parse: (value: string) => value as "public" | "confidential",
        placeholder: "TYPE",
      },
      redirectUris: oidcTextFlag("Comma-separated exact redirect URIs"),
      postLogoutRedirectUris: { ...oidcTextFlag("Comma-separated post-logout redirect URIs"), optional: true as const },
      allowedScopes: { ...oidcTextFlag("Comma-separated allowed scopes"), optional: true as const },
      accessTokenLifetimeSeconds: { ...oidcLifetimeFlag("Access token lifetime in seconds"), optional: true as const },
      idTokenLifetimeSeconds: { ...oidcLifetimeFlag("ID token lifetime in seconds"), optional: true as const },
      refreshTokenIdleLifetimeSeconds: {
        ...oidcLifetimeFlag("Refresh token idle lifetime in seconds"),
        optional: true as const,
      },
      refreshTokenAbsoluteLifetimeSeconds: {
        ...oidcLifetimeFlag("Refresh token absolute lifetime in seconds"),
        optional: true as const,
      },
      grantTypes: { ...oidcTextFlag("Comma-separated grant types"), optional: true as const },
      responseTypes: { ...oidcTextFlag("Comma-separated response types"), optional: true as const },
      devMode: {
        brief: "Allow plain-http redirects (development only)",
        kind: "boolean" as const,
        optional: true as const,
      },
      accessTokenRoleAssertion: {
        brief: "Include project roles in access tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      additionalOrigins: { ...oidcTextFlag("Comma-separated additional browser origins"), optional: true as const },
      idTokenRoleAssertion: {
        brief: "Include project roles in ID tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      idTokenUserinfoAssertion: {
        brief: "Include scoped claims from UserInfo in ID tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      projectId: { ...oidcTextFlag("Linked project ID (UUIDv7 or migrated numeric ID)"), optional: true as const },
      trusted: { brief: "Skip consent for this client", kind: "boolean" as const, optional: true as const },
      requireConsent: { brief: "Require consent", kind: "boolean" as const, optional: true as const },
    },
  },
  docs: { brief: "Create an OIDC client (requires system authorization)" },
})

const oidcClientListCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcListRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientList(realmId, oidcListQueryCreate(flags)),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: { flags: { ...oidcCommonFlags(), ...oidcListFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "List OIDC clients" },
})

const oidcClientGetCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcClientGetFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientGet(
        realmId,
        flags.clientId,
        flags.ifModifiedSince === undefined ? undefined : { ifModifiedSince: flags.ifModifiedSince },
      ),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      clientId: oidcIdFlag("Client UUID"),
      ifModifiedSince: ifModifiedSinceFlag(),
    },
  },
  docs: { brief: "Get an OIDC client" },
})

const oidcClientUpdateCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcClientUpdateFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    if (flags.projectId !== undefined && flags.clearProjectId === true) {
      this.process.stderr.write("--project-id and --clear-project-id are mutually exclusive.\n")
      this.process.exitCode = 1
      return
    }
    if (flags.applicationId !== undefined && flags.clearApplicationId === true) {
      this.process.stderr.write("--application-id and --clear-application-id are mutually exclusive.\n")
      this.process.exitCode = 1
      return
    }
    for (const [value, clear, name] of [
      [
        flags.accessTokenLifetimeSeconds,
        flags.clearAccessTokenLifetimeSeconds,
        "--access-token-lifetime-seconds/--clear-access-token-lifetime-seconds",
      ],
      [
        flags.idTokenLifetimeSeconds,
        flags.clearIdTokenLifetimeSeconds,
        "--id-token-lifetime-seconds/--clear-id-token-lifetime-seconds",
      ],
      [
        flags.refreshTokenIdleLifetimeSeconds,
        flags.clearRefreshTokenIdleLifetimeSeconds,
        "--refresh-token-idle-lifetime-seconds/--clear-refresh-token-idle-lifetime-seconds",
      ],
      [
        flags.refreshTokenAbsoluteLifetimeSeconds,
        flags.clearRefreshTokenAbsoluteLifetimeSeconds,
        "--refresh-token-absolute-lifetime-seconds/--clear-refresh-token-absolute-lifetime-seconds",
      ],
    ] as const) {
      if (value !== undefined && clear === true) {
        this.process.stderr.write(`${name} are mutually exclusive.\n`)
        this.process.exitCode = 1
        return
      }
    }
    if (flags.devMode === true && flags.noDevMode === true) {
      this.process.stderr.write("--dev-mode and --no-dev-mode are mutually exclusive.\n")
      this.process.exitCode = 1
      return
    }
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientUpdate(realmId, flags.clientId, {
        ...(flags.accessTokenRoleAssertion === undefined
          ? {}
          : { accessTokenRoleAssertion: flags.accessTokenRoleAssertion }),
        ...(flags.additionalOrigins === undefined
          ? {}
          : { additionalOrigins: splitValues(flags.additionalOrigins, []) }),
        ...(flags.allowedScopes === undefined ? {} : { allowedScopes: splitValues(flags.allowedScopes, []) }),
        ...(flags.clearProjectId === true ? { projectId: null } : {}),
        ...(flags.clearApplicationId === true ? { applicationId: null } : {}),
        ...(flags.clearAccessTokenLifetimeSeconds === true ? { accessTokenLifetimeSeconds: null } : {}),
        ...(flags.clearIdTokenLifetimeSeconds === true ? { idTokenLifetimeSeconds: null } : {}),
        ...(flags.clearRefreshTokenIdleLifetimeSeconds === true ? { refreshTokenIdleLifetimeSeconds: null } : {}),
        ...(flags.clearRefreshTokenAbsoluteLifetimeSeconds === true
          ? { refreshTokenAbsoluteLifetimeSeconds: null }
          : {}),
        ...(flags.accessTokenLifetimeSeconds === undefined
          ? {}
          : { accessTokenLifetimeSeconds: flags.accessTokenLifetimeSeconds }),
        ...(flags.idTokenLifetimeSeconds === undefined ? {} : { idTokenLifetimeSeconds: flags.idTokenLifetimeSeconds }),
        ...(flags.refreshTokenIdleLifetimeSeconds === undefined
          ? {}
          : { refreshTokenIdleLifetimeSeconds: flags.refreshTokenIdleLifetimeSeconds }),
        ...(flags.refreshTokenAbsoluteLifetimeSeconds === undefined
          ? {}
          : { refreshTokenAbsoluteLifetimeSeconds: flags.refreshTokenAbsoluteLifetimeSeconds }),
        ...(flags.devMode === true || flags.noDevMode === true ? { devMode: flags.devMode === true } : {}),
        ...(flags.grantTypes === undefined
          ? {}
          : { grantTypes: splitValues(flags.grantTypes, []) as ("authorization_code" | "refresh_token")[] }),
        ...(flags.responseTypes === undefined
          ? {}
          : { responseTypes: splitValues(flags.responseTypes, []) as "code"[] }),
        ...(flags.idTokenRoleAssertion === undefined ? {} : { idTokenRoleAssertion: flags.idTokenRoleAssertion }),
        ...(flags.idTokenUserinfoAssertion === undefined
          ? {}
          : { idTokenUserinfoAssertion: flags.idTokenUserinfoAssertion }),
        ...(flags.name === undefined ? {} : { name: flags.name }),
        ...(flags.postLogoutRedirectUris === undefined
          ? {}
          : { postLogoutRedirectUris: splitValues(flags.postLogoutRedirectUris, []) }),
        ...(flags.projectId === undefined ? {} : { projectId: flags.projectId }),
        ...(flags.applicationId === undefined ? {} : { applicationId: flags.applicationId }),
        ...(flags.redirectUris === undefined ? {} : { redirectUris: splitValues(flags.redirectUris, []) }),
        ...(flags.requireConsent === undefined ? {} : { requireConsent: flags.requireConsent }),
        ...(flags.trusted === undefined ? {} : { trusted: flags.trusted }),
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      clientId: oidcIdFlag("Client UUID"),
      name: { ...oidcTextFlag("Client display name"), optional: true as const },
      accessTokenLifetimeSeconds: { ...oidcLifetimeFlag("Access token lifetime in seconds"), optional: true as const },
      clearAccessTokenLifetimeSeconds: {
        brief: "Clear the access token lifetime back to the default",
        kind: "boolean" as const,
        optional: true as const,
      },
      idTokenLifetimeSeconds: { ...oidcLifetimeFlag("ID token lifetime in seconds"), optional: true as const },
      clearIdTokenLifetimeSeconds: {
        brief: "Clear the ID token lifetime back to the default",
        kind: "boolean" as const,
        optional: true as const,
      },
      refreshTokenIdleLifetimeSeconds: {
        ...oidcLifetimeFlag("Refresh token idle lifetime in seconds"),
        optional: true as const,
      },
      clearRefreshTokenIdleLifetimeSeconds: {
        brief: "Clear the refresh token idle lifetime",
        kind: "boolean" as const,
        optional: true as const,
      },
      refreshTokenAbsoluteLifetimeSeconds: {
        ...oidcLifetimeFlag("Refresh token absolute lifetime in seconds"),
        optional: true as const,
      },
      clearRefreshTokenAbsoluteLifetimeSeconds: {
        brief: "Clear the refresh token absolute lifetime back to the default",
        kind: "boolean" as const,
        optional: true as const,
      },
      grantTypes: { ...oidcTextFlag("Comma-separated grant types"), optional: true as const },
      responseTypes: { ...oidcTextFlag("Comma-separated response types"), optional: true as const },
      devMode: {
        brief: "Allow plain-http redirects (development only)",
        kind: "boolean" as const,
        optional: true as const,
      },
      noDevMode: {
        brief: "Require https redirects",
        kind: "boolean" as const,
        optional: true as const,
      },
      redirectUris: { ...oidcTextFlag("Comma-separated exact redirect URIs"), optional: true as const },
      postLogoutRedirectUris: { ...oidcTextFlag("Comma-separated post-logout redirect URIs"), optional: true as const },
      allowedScopes: { ...oidcTextFlag("Comma-separated allowed scopes"), optional: true as const },
      accessTokenRoleAssertion: {
        brief: "Include project roles in access tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      additionalOrigins: { ...oidcTextFlag("Comma-separated additional browser origins"), optional: true as const },
      idTokenRoleAssertion: {
        brief: "Include project roles in ID tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      idTokenUserinfoAssertion: {
        brief: "Include scoped claims from UserInfo in ID tokens",
        kind: "boolean" as const,
        optional: true as const,
      },
      projectId: {
        ...oidcTextFlag("Linked project ID (UUIDv7 or migrated numeric ID)"),
        optional: true as const,
      },
      clearProjectId: {
        brief: "Clear the linked project",
        kind: "boolean" as const,
        optional: true as const,
      },
      applicationId: {
        ...oidcTextFlag("Linked application ID (UUIDv7)"),
        optional: true as const,
      },
      clearApplicationId: {
        brief: "Clear the linked application",
        kind: "boolean" as const,
        optional: true as const,
      },
      trusted: { brief: "Skip consent for this client", kind: "boolean" as const, optional: true as const },
      requireConsent: { brief: "Require consent", kind: "boolean" as const, optional: true as const },
    },
  },
  docs: { brief: "Update an OIDC client" },
})

const oidcCodelineClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcCodelineClientEnsureFlags) {
    const { envFile: _codelineEnvFile, ...connectionFlags } = flags
    const connection = await oidcCliConnectionResolve(this, connectionFlags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    const envFile = flags.envFile ?? this.process.env?.CODELINE_ENV_FILE
    if (realmId === undefined || envFile === undefined || envFile.length === 0) {
      if (envFile === undefined || envFile.length === 0) {
        this.process.stderr.write("Expected input for --env-file or CODELINE_ENV_FILE\n")
        this.process.exitCode = 1
      }
      return
    }
    oidcCliResultWrite(
      this,
      await oidcCodelineClientEnsure({
        api: oidcCliClientCreate(connection.data),
        clientId: flags.clientId,
        envFilePath: envFile,
        name: flags.name ?? "Codeline preview",
        realmId,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      clientId: { ...oidcIdFlag("Existing Codeline client UUID"), optional: true as const },
      envFile: { ...oidcTextFlag("Existing ignored Codeline environment file"), optional: true as const },
      name: { ...oidcTextFlag("Codeline client display name"), optional: true as const },
    },
  },
  docs: { brief: "Ensure the confidential Codeline OIDC client without exposing its secret" },
})

const oidcCodelineProductionClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    const result = await oidcCodelineProductionClientEnsure({
      credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
      homeDirectory: "/home/authworks",
    })
    if (result.success) return
    this.process.stderr.write(`${result.errorMessage ?? "The production Codeline client ensure failed."}\n`)
    this.process.exitCode = 1
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure the fixed production Codeline client with a one-time machine credential handoff" },
})

const oidcCodelineProductionSecretRotateCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcCodelineProductionSecretRotate({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(oidcCodelineSecretRotateFailureOutputCreate(result))
      this.process.exitCode = oidcCodelineSecretRotateExitCodeGet(result)
    } catch (_error) {
      const code = "oidc.codeline-secret-rotate.internal-failed"
      this.process.stderr.write(oidcCodelineSecretRotateFailureOutputCreate(code))
      this.process.exitCode = oidcCodelineSecretRotateExitCodeGet(code)
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Rotate only the exact fixed production Codeline client secret for machine handoff" },
})

const oidcMultichatProductionClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatProductionClientEnsure({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(result.errorMessage ?? "The production Multichat client ensure failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The production Multichat client ensure failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure the fixed production Multichat client with a one-time machine credential handoff" },
})

const oidcMultichatDevelopmentClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatDevelopmentClientEnsure({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(result.errorMessage ?? "The development Multichat client ensure failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The development Multichat client ensure failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure the fixed development Multichat client with a one-time machine credential handoff" },
})

const oidcMultichatDevClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatDevClientEnsure({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(result.errorMessage ?? "The dev Multichat client ensure failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The dev Multichat client ensure failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure the fixed Multichat per-user dev server client with a one-time machine credential handoff" },
})

function oidcProjectEnsureCommandCreate(projectSlug: string, environment: "production" | "development") {
  const project = oidcProjectBoundaryRegistry[projectSlug]
  const displayName = project?.displayName ?? projectSlug
  const environmentLabel = environment === "production" ? "production" : "development"
  return buildCommand({
    async func(this: ApplicationContext) {
      try {
        const ensure =
          environment === "production" ? oidcProjectProductionClientEnsure : oidcProjectDevelopmentClientEnsure
        const result = await ensure({
          credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
          homeDirectory: "/home/authworks",
          project: projectSlug,
        })
        if (result.success) return
        this.process.stderr.write(result.errorMessage ?? `The ${environmentLabel} ${displayName} client ensure failed.`)
        this.process.exitCode = 1
      } catch (_error) {
        this.process.stderr.write(`The ${environmentLabel} ${displayName} client ensure failed.`)
        this.process.exitCode = 1
      }
    },
    parameters: { flags: {} },
    docs: {
      brief: `Ensure the fixed ${environmentLabel} ${displayName} client with a one-time machine credential handoff`,
    },
  })
}

const authworksEventorenProductionEnsureCommand = oidcProjectEnsureCommandCreate("eventoren", "production")
const authworksEventorenDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("eventoren", "development")
const authworksSolidConvexProductionEnsureCommand = oidcProjectEnsureCommandCreate("solid-convex", "production")
const authworksSolidConvexDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("solid-convex", "development")
const authworksGruppenplanV2ProductionEnsureCommand = oidcProjectEnsureCommandCreate("gruppenplan-v2", "production")
const authworksGruppenplanV2DevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("gruppenplan-v2", "development")
const authworksSemesterkurProductionEnsureCommand = oidcProjectEnsureCommandCreate("semesterkur", "production")
const authworksSemesterkurDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("semesterkur", "development")
const authworksCoachingcompanyProductionEnsureCommand = oidcProjectEnsureCommandCreate("coachingcompany", "production")
const authworksCoachingcompanyDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate(
  "coachingcompany",
  "development",
)
const authworksFilmschauspielschuleProductionEnsureCommand = oidcProjectEnsureCommandCreate(
  "filmschauspielschule",
  "production",
)
const authworksFilmschauspielschuleDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate(
  "filmschauspielschule",
  "development",
)
const authworksCrmProductionEnsureCommand = oidcProjectEnsureCommandCreate("crm", "production")
const authworksCrmDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("crm", "development")
const authworksAllgroupsChatProductionEnsureCommand = oidcProjectEnsureCommandCreate("allgroups-chat", "production")
const authworksAllgroupsChatDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("allgroups-chat", "development")
const authworksAkademieProductionEnsureCommand = oidcProjectEnsureCommandCreate("akademie", "production")
const authworksAkademieDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("akademie", "development")
const authworksArchiveProductionEnsureCommand = oidcProjectEnsureCommandCreate("archive", "production")
const authworksArchiveDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("archive", "development")
const authworksBillingProductionEnsureCommand = oidcProjectEnsureCommandCreate("billing", "production")
const authworksBillingDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("billing", "development")
const authworksServicesProductionEnsureCommand = oidcProjectEnsureCommandCreate("services", "production")
const authworksServicesDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("services", "development")
const authworksSiteCrawlerProductionEnsureCommand = oidcProjectEnsureCommandCreate("site-crawler", "production")
const authworksSiteCrawlerDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("site-crawler", "development")
const authworksMultisubProductionEnsureCommand = oidcProjectEnsureCommandCreate("multisub", "production")
const authworksMultisubDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("multisub", "development")
const authworksWorkProductionEnsureCommand = oidcProjectEnsureCommandCreate("work", "production")
const authworksWorkDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("work", "development")
const authworksAssetsServiceProductionEnsureCommand = oidcProjectEnsureCommandCreate("assets-service", "production")
const authworksAssetsServiceDevelopmentEnsureCommand = oidcProjectEnsureCommandCreate("assets-service", "development")

function oidcProjectSecretRotateCommandCreate(projectSlug: string, environment: "production" | "development") {
  const project = oidcProjectBoundaryRegistry[projectSlug]
  const displayName = project?.displayName ?? projectSlug
  const environmentLabel = environment === "production" ? "production" : "development"
  return buildCommand({
    async func(this: ApplicationContext) {
      try {
        const rotate =
          environment === "production" ? oidcProjectProductionSecretRotate : oidcProjectDevelopmentSecretRotate
        const result = await rotate({
          credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
          homeDirectory: "/home/authworks",
          project: projectSlug,
        })
        if (result.success) return
        this.process.stderr.write(
          result.errorMessage ?? `The ${environmentLabel} ${displayName} secret rotation failed.`,
        )
        this.process.exitCode = 1
      } catch (_error) {
        this.process.stderr.write(`The ${environmentLabel} ${displayName} secret rotation failed.`)
        this.process.exitCode = 1
      }
    },
    parameters: { flags: {} },
    docs: {
      brief: `Rotate only the exact fixed ${environmentLabel} ${displayName} client secret for machine handoff`,
    },
  })
}

const authworksArchiveProductionSecretRotateCommand = oidcProjectSecretRotateCommandCreate("archive", "production")
const authworksArchiveDevelopmentSecretRotateCommand = oidcProjectSecretRotateCommandCreate("archive", "development")

const oidcLeoConvexProductionClientEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcLeoConvexProductionClientEnsure({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(`${result.errorMessage ?? "The production Leo Convex client ensure failed."}\n`)
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The production Leo Convex client ensure failed.\n")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure the fixed production Leo Convex OIDC client with a one-time machine credential handoff" },
})

const oidcMultichatProductionSecretRotateCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatProductionSecretRotate({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(result.errorMessage ?? "The production Multichat secret rotation failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The production Multichat secret rotation failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Rotate only the exact fixed production Multichat client secret for machine handoff" },
})

const oidcMultichatDevelopmentSecretRotateCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatDevelopmentSecretRotate({
        credentialEnvelopeWrite: (envelope) => this.process.stdout.write(`${envelope}\n`),
        homeDirectory: "/home/authworks",
      })
      if (result.success) return
      this.process.stderr.write(result.errorMessage ?? "The development Multichat secret rotation failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The development Multichat secret rotation failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Rotate only the exact fixed development Multichat client secret for machine handoff" },
})

const oidcCodelineProductionOrganizationIdGetCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcCodelineProductionOrganizationIdGet({ homeDirectory: "/home/authworks" })
      if (result.success) {
        this.process.stdout.write(`${JSON.stringify(result.data)}\n`)
        return
      }
      this.process.stderr.write(oidcCodelineProductionOrganizationIdGetFailureOutputCreate(result))
      this.process.exitCode = oidcCodelineProductionOrganizationIdGetExitCodeGet(result)
    } catch (_error) {
      const code = "oidc.codeline-organization-id-get.internal-failed"
      this.process.stderr.write(oidcCodelineProductionOrganizationIdGetFailureOutputCreate(code))
      this.process.exitCode = oidcCodelineProductionOrganizationIdGetExitCodeGet(code)
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Read the fixed Contentoren production organization ID for one machine handoff" },
})

const oidcMultichatProductionOrganizationIdGetCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcMultichatProductionOrganizationIdGet({ homeDirectory: "/home/authworks" })
      if (result.success) {
        this.process.stdout.write(`${JSON.stringify(result.data)}\n`)
        return
      }
      this.process.stderr.write(result.errorMessage ?? "The production Multichat organization ID read failed.")
      this.process.exitCode = 1
    } catch (_error) {
      this.process.stderr.write("The production Multichat organization ID read failed.")
      this.process.exitCode = 1
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Read the fixed Contentoren organization ID for Multichat without mutation" },
})

const oidcProductionSigningKeyEnsureCommand = buildCommand({
  async func(this: ApplicationContext) {
    try {
      const result = await oidcProductionSigningKeyEnsure({ homeDirectory: "/home/authworks" })
      if (result.success) {
        this.process.stdout.write(`${result.data}\n`)
        return
      }
      this.process.stderr.write(oidcProductionSigningKeyEnsureFailureOutputCreate(result))
      this.process.exitCode = oidcProductionSigningKeyEnsureExitCodeGet(result)
    } catch (_error) {
      const code = "oidc.production-signing-key-ensure.internal-failed"
      this.process.stderr.write(oidcProductionSigningKeyEnsureFailureOutputCreate(code))
      this.process.exitCode = oidcProductionSigningKeyEnsureExitCodeGet(code)
    }
  },
  parameters: { flags: {} },
  docs: { brief: "Ensure one active RS256 signing key for the fixed production realm without rotating" },
})

const oidcClientSecretRotateCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcClientFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientSecretRotate(realmId, flags.clientId),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag(), clientId: oidcIdFlag("Client UUID") },
  },
  docs: { brief: "Rotate an OIDC client secret" },
})

const oidcSigningKeyCreateCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(this, await oidcCliClientCreate(connection.data).oidcSigningKeyCreate(realmId), [
      connection.data.token,
      connection.data.systemToken,
    ])
  },
  parameters: { flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "Create and activate an OIDC signing key" },
})

const oidcSigningKeyListCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcListRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcSigningKeyList(realmId, oidcListQueryCreate(flags)),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: { flags: { ...oidcCommonFlags(), ...oidcListFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "List OIDC signing keys" },
})

const oidcSigningKeyDeleteCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags & { signingKeyId: string }) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcSigningKeyDelete(realmId, flags.signingKeyId),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      signingKeyId: oidcIdFlag("Signing key UUID"),
    },
  },
  docs: { brief: "Delete a retired OIDC signing key" },
})

const oidcSigningKeyRetireCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags & { signingKeyId: string }) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcSigningKeyLifecycleSet(realmId, flags.signingKeyId, {
        status: "retired",
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      signingKeyId: oidcIdFlag("Signing key UUID"),
    },
  },
  docs: { brief: "Retire an OIDC signing key" },
})

const oidcConsentListCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcConsentListFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcConsentList(realmId, flags.userId, oidcListQueryCreate(flags)),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: { ...oidcCommonFlags(), ...oidcListFlags(), realmId: oidcRealmIdFlag(), userId: oidcIdFlag("User UUID") },
  },
  docs: { brief: "List persisted OIDC consents" },
})

const oidcConsentRevokeCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcConsentFlags & { clientId: string }) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcConsentRevoke(realmId, flags.userId, {
        client_id: flags.clientId,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      userId: oidcIdFlag("User UUID"),
      clientId: oidcIdFlag("Client UUID"),
    },
  },
  docs: { brief: "Revoke a persisted OIDC consent" },
})

const oidcClientLifecycleSetCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcClientFlags & { status: "active" | "inactive" | "removed" }) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientLifecycleSet(realmId, flags.clientId, {
        status: flags.status,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      clientId: oidcIdFlag("Client UUID"),
      status: {
        brief: "Client lifecycle status",
        kind: "parsed" as const,
        parse: (value: string) => value as "active" | "inactive" | "removed",
        placeholder: "STATUS",
      },
    },
  },
  docs: { brief: "Set an OIDC client lifecycle status" },
})

const oidcClientSecretRevokeCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcClientFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcClientSecretRevoke(realmId, flags.clientId),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag(), clientId: oidcIdFlag("Client UUID") },
  },
  docs: { brief: "Revoke an OIDC client secret" },
})

const oidcSigningKeyLifecycleSetCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags & { signingKeyId: string; status: "retired" }) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcSigningKeyLifecycleSet(realmId, flags.signingKeyId, {
        status: flags.status,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      realmId: oidcRealmIdFlag(),
      signingKeyId: oidcIdFlag("Signing key UUID"),
      status: {
        brief: "Signing key lifecycle status",
        kind: "parsed" as const,
        parse: (value: string) => value as "retired",
        placeholder: "STATUS",
      },
    },
  },
  docs: { brief: "Set an OIDC signing key lifecycle status" },
})

const oidcSigningKeyEnsureActiveCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(this, await oidcCliClientCreate(connection.data).oidcSigningKeyEnsureActive(realmId), [
      connection.data.token,
      connection.data.systemToken,
    ])
  },
  parameters: { flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "Ensure one active OIDC signing key without rotating" },
})

const oidcConsentMeListCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcListRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcConsentMeList(realmId, oidcListQueryCreate(flags)),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: { flags: { ...oidcCommonFlags(), ...oidcListFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "List the current user OIDC consents" },
})

const oidcConsentMeRevokeCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags & { clientId: string }) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcConsentMeRevoke(realmId, {
        client_id: flags.clientId,
      }),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag(), clientId: oidcIdFlag("Client UUID") },
  },
  docs: { brief: "Revoke a current user OIDC consent" },
})

const oidcRefreshTokenMeListCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcListRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcRefreshTokenMeList(realmId, oidcListQueryCreate(flags)),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: { flags: { ...oidcCommonFlags(), ...oidcListFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "List the current user OIDC refresh tokens" },
})

const oidcRefreshTokenMeRevokeCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags & { familyId: string }) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcRefreshTokenMeRevoke(realmId, flags.familyId),
      [connection.data.token, connection.data.systemToken],
    )
  },
  parameters: {
    flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag(), familyId: oidcIdFlag("Refresh token family UUID") },
  },
  docs: { brief: "Revoke a current user OIDC refresh token family" },
})

const oidcRefreshTokenMeRevokeAllCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcRealmFlags) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    const realmId = scopeIdResolve(this, connection.data.realmId, "realm")
    if (realmId === undefined) return
    oidcCliResultWrite(this, await oidcCliClientCreate(connection.data).oidcRefreshTokenMeRevokeAll(realmId), [
      connection.data.token,
      connection.data.systemToken,
    ])
  },
  parameters: { flags: { ...oidcCommonFlags(), realmId: oidcRealmIdFlag() } },
  docs: { brief: "Revoke all current user OIDC refresh tokens" },
})

const oidcDiscoveryGetCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcCliFlags) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    oidcCliResultWrite(this, await oidcCliClientCreate(connection.data).oidcDiscoveryGet(), [
      connection.data.token,
      connection.data.systemToken,
    ])
  },
  parameters: { flags: { ...oidcCommonFlags() } },
  docs: { brief: "Read the OIDC discovery document" },
})

const oidcJwksGetCommand = buildCommand({
  async func(this: ApplicationContext, flags: OidcCliFlags) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    oidcCliResultWrite(this, await oidcCliClientCreate(connection.data).oidcJwksGet(), [
      connection.data.token,
      connection.data.systemToken,
    ])
  },
  parameters: { flags: { ...oidcCommonFlags() } },
  docs: { brief: "Read the OIDC JSON Web Key Set" },
})

const oidcTokenRevokeCommand = buildCommand({
  async func(
    this: ApplicationContext,
    flags: OidcCliFlags & {
      revokedToken: string
      clientId?: string
      clientSecret?: string
      tokenTypeHint?: "access_token" | "refresh_token"
    },
  ) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcTokenRevoke({
        ...(flags.clientId === undefined ? {} : { client_id: flags.clientId }),
        ...(flags.clientSecret === undefined ? {} : { client_secret: flags.clientSecret }),
        token: flags.revokedToken,
        ...(flags.tokenTypeHint === undefined ? {} : { token_type_hint: flags.tokenTypeHint }),
      }),
      [connection.data.token, connection.data.systemToken, flags.revokedToken, flags.clientSecret],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      revokedToken: oidcTextFlag("Token value to revoke"),
      clientId: { ...oidcIdFlag("Client UUID"), optional: true as const },
      clientSecret: { ...oidcTextFlag("Client secret"), optional: true as const },
      tokenTypeHint: {
        brief: "Token type hint",
        kind: "parsed" as const,
        optional: true as const,
        parse: (value: string) => value as "access_token" | "refresh_token",
        placeholder: "TYPE",
      },
    },
  },
  docs: { brief: "Revoke an OIDC access or refresh token" },
})

const oidcLogoutCommand = buildCommand({
  async func(
    this: ApplicationContext,
    flags: OidcCliFlags & {
      clientId?: string
      idTokenHint?: string
      postLogoutRedirectUri?: string
      state?: string
    },
  ) {
    const connection = await oidcCliConnectionResolve(this, flags, false)
    if (!connection.success) {
      oidcCliResultWrite(this, connection)
      return
    }
    oidcCliResultWrite(
      this,
      await oidcCliClientCreate(connection.data).oidcLogout({
        ...(flags.clientId === undefined ? {} : { client_id: flags.clientId }),
        ...(flags.idTokenHint === undefined ? {} : { id_token_hint: flags.idTokenHint }),
        ...(flags.postLogoutRedirectUri === undefined ? {} : { post_logout_redirect_uri: flags.postLogoutRedirectUri }),
        ...(flags.state === undefined ? {} : { state: flags.state }),
      }),
      [connection.data.token, flags.idTokenHint],
    )
  },
  parameters: {
    flags: {
      ...oidcCommonFlags(),
      clientId: { ...oidcIdFlag("Client UUID"), optional: true as const },
      idTokenHint: { ...oidcTextFlag("ID token hint"), optional: true as const },
      postLogoutRedirectUri: { ...oidcTextFlag("Exact registered post-logout redirect URI"), optional: true as const },
      state: { ...oidcTextFlag("Post-logout state"), optional: true as const },
    },
  },
  docs: { brief: "Perform RP-initiated OIDC logout" },
})

export const oidcCliCommands = buildRouteMap({
  routes: {
    clientCreate: oidcClientCreateCommand,
    clientEnsure: oidcCodelineClientEnsureCommand,
    codelineProductionEnsure: oidcCodelineProductionClientEnsureCommand,
    codelineProductionOrganizationIdGet: oidcCodelineProductionOrganizationIdGetCommand,
    codelineProductionSecretRotate: oidcCodelineProductionSecretRotateCommand,
    multichatProductionEnsure: oidcMultichatProductionClientEnsureCommand,
    multichatDevelopmentEnsure: oidcMultichatDevelopmentClientEnsureCommand,
    multichatDevEnsure: oidcMultichatDevClientEnsureCommand,
    authworksEventorenProductionEnsure: authworksEventorenProductionEnsureCommand,
    authworksEventorenDevelopmentEnsure: authworksEventorenDevelopmentEnsureCommand,
    authworksSolidConvexProductionEnsure: authworksSolidConvexProductionEnsureCommand,
    authworksSolidConvexDevelopmentEnsure: authworksSolidConvexDevelopmentEnsureCommand,
    authworksGruppenplanV2ProductionEnsure: authworksGruppenplanV2ProductionEnsureCommand,
    authworksGruppenplanV2DevelopmentEnsure: authworksGruppenplanV2DevelopmentEnsureCommand,
    authworksSemesterkurProductionEnsure: authworksSemesterkurProductionEnsureCommand,
    authworksSemesterkurDevelopmentEnsure: authworksSemesterkurDevelopmentEnsureCommand,
    authworksCoachingcompanyProductionEnsure: authworksCoachingcompanyProductionEnsureCommand,
    authworksCoachingcompanyDevelopmentEnsure: authworksCoachingcompanyDevelopmentEnsureCommand,
    authworksFilmschauspielschuleProductionEnsure: authworksFilmschauspielschuleProductionEnsureCommand,
    authworksFilmschauspielschuleDevelopmentEnsure: authworksFilmschauspielschuleDevelopmentEnsureCommand,
    authworksCrmProductionEnsure: authworksCrmProductionEnsureCommand,
    authworksCrmDevelopmentEnsure: authworksCrmDevelopmentEnsureCommand,
    authworksAllgroupsChatProductionEnsure: authworksAllgroupsChatProductionEnsureCommand,
    authworksAllgroupsChatDevelopmentEnsure: authworksAllgroupsChatDevelopmentEnsureCommand,
    authworksAkademieProductionEnsure: authworksAkademieProductionEnsureCommand,
    authworksAkademieDevelopmentEnsure: authworksAkademieDevelopmentEnsureCommand,
    authworksArchiveProductionEnsure: authworksArchiveProductionEnsureCommand,
    authworksArchiveDevelopmentEnsure: authworksArchiveDevelopmentEnsureCommand,
    authworksBillingProductionEnsure: authworksBillingProductionEnsureCommand,
    authworksBillingDevelopmentEnsure: authworksBillingDevelopmentEnsureCommand,
    authworksServicesProductionEnsure: authworksServicesProductionEnsureCommand,
    authworksServicesDevelopmentEnsure: authworksServicesDevelopmentEnsureCommand,
    authworksSiteCrawlerProductionEnsure: authworksSiteCrawlerProductionEnsureCommand,
    authworksSiteCrawlerDevelopmentEnsure: authworksSiteCrawlerDevelopmentEnsureCommand,
    authworksMultisubProductionEnsure: authworksMultisubProductionEnsureCommand,
    authworksMultisubDevelopmentEnsure: authworksMultisubDevelopmentEnsureCommand,
    authworksWorkProductionEnsure: authworksWorkProductionEnsureCommand,
    authworksWorkDevelopmentEnsure: authworksWorkDevelopmentEnsureCommand,
    authworksAssetsServiceProductionEnsure: authworksAssetsServiceProductionEnsureCommand,
    authworksAssetsServiceDevelopmentEnsure: authworksAssetsServiceDevelopmentEnsureCommand,
    authworksArchiveProductionSecretRotate: authworksArchiveProductionSecretRotateCommand,
    authworksArchiveDevelopmentSecretRotate: authworksArchiveDevelopmentSecretRotateCommand,
    leoConvexProductionEnsure: oidcLeoConvexProductionClientEnsureCommand,
    multichatProductionSecretRotate: oidcMultichatProductionSecretRotateCommand,
    multichatDevelopmentSecretRotate: oidcMultichatDevelopmentSecretRotateCommand,
    multichatProductionOrganizationIdGet: oidcMultichatProductionOrganizationIdGetCommand,
    clientGet: oidcClientGetCommand,
    clientList: oidcClientListCommand,
    clientUpdate: oidcClientUpdateCommand,
    clientLifecycleSet: oidcClientLifecycleSetCommand,
    clientSecretRotate: oidcClientSecretRotateCommand,
    clientSecretRevoke: oidcClientSecretRevokeCommand,
    keyCreate: oidcSigningKeyCreateCommand,
    keyList: oidcSigningKeyListCommand,
    keyRetire: oidcSigningKeyRetireCommand,
    keyDelete: oidcSigningKeyDeleteCommand,
    keyLifecycleSet: oidcSigningKeyLifecycleSetCommand,
    keyEnsureActive: oidcSigningKeyEnsureActiveCommand,
    productionSigningKeyEnsure: oidcProductionSigningKeyEnsureCommand,
    consentList: oidcConsentListCommand,
    consentRevoke: oidcConsentRevokeCommand,
    consentMeList: oidcConsentMeListCommand,
    consentMeRevoke: oidcConsentMeRevokeCommand,
    refreshTokenMeList: oidcRefreshTokenMeListCommand,
    refreshTokenMeRevoke: oidcRefreshTokenMeRevokeCommand,
    refreshTokenMeRevokeAll: oidcRefreshTokenMeRevokeAllCommand,
    discoveryGet: oidcDiscoveryGetCommand,
    jwksGet: oidcJwksGetCommand,
    tokenRevoke: oidcTokenRevokeCommand,
    logout: oidcLogoutCommand,
  },
  docs: { brief: "OIDC client and signing-key administration" },
})

async function oidcCliConnectionResolve(context: ApplicationContext, flags: OidcCliFlags, requireSystemToken = true) {
  const connection = await connectionProfileCliConnectionResolve(flags, { environment: context.process.env })
  if (!connection.success) return connection
  const systemToken = connectionProfileCliSystemTokenResolve(flags.systemToken, context.process.env)
  if (requireSystemToken && systemToken === undefined)
    return resultErrorCreate(
      "oidcCliConnectionResolve",
      "This OIDC command requires a system credential. Provide --system-token or set AUTHWORKS_SYSTEM_SECRET. --token is a user session and is not valid for system endpoints. For interactive administration, use the browser realm-owner/admin UI, or use the application's fixed-purpose ensure command.",
    )
  return {
    data: {
      ...connection.data,
      systemToken,
    },
    success: true as const,
  }
}

function oidcCliClientCreate(flags: OidcCliFlags) {
  return oidcApiClientCreate({
    baseUrl: flags.server ?? "http://127.0.0.1:3000",
    systemToken: flags.systemToken,
    token: flags.token,
  })
}

function oidcCliResultWrite(
  context: ApplicationContext,
  result: { data?: unknown; errorMessage?: string; status?: "current" | "unchanged"; success: boolean },
  secrets: readonly (string | undefined)[] = [],
) {
  if (!result.success) {
    context.process.stderr.write(
      `${connectionProfileCliOutputRedact(result.errorMessage ?? "The request failed.", secrets)}\n`,
    )
    context.process.exitCode = 1
    return
  }
  if (result.status === "unchanged") {
    context.process.stderr.write("304 Not Modified\n")
    return
  }
  context.process.stdout.write(
    `${connectionProfileCliOutputRedact(JSON.stringify(result.data) ?? "undefined", secrets)}\n`,
  )
}

function oidcCommonFlags() {
  return {
    ...connectionProfileCliCentralFlags(),
    server: {
      brief: "Authworks server URL",
      kind: "parsed" as const,
      optional: true as const,
      parse: (value: string) => value,
      placeholder: "URL",
    },
    token: {
      brief: "User bearer token (not valid for system endpoints)",
      kind: "parsed" as const,
      optional: true as const,
      parse: (value: string) => value,
      placeholder: "TOKEN",
    },
    systemToken: {
      brief: "System bearer token for system endpoints; overrides AUTHWORKS_SYSTEM_SECRET",
      kind: "parsed" as const,
      optional: true as const,
      parse: (value: string) => value,
      placeholder: "TOKEN",
    },
  }
}

function oidcListFlags() {
  return {
    pageSize: { ...oidcTextFlag("Maximum items per page"), optional: true as const },
    pageToken: { ...oidcTextFlag("Opaque page token"), optional: true as const },
    sortBy: { ...oidcTextFlag("Sort field"), optional: true as const },
    sortDirection: {
      ...oidcTextFlag("Sort direction"),
      optional: true as const,
      parse: (value: string) => value as "asc" | "desc",
    },
  }
}

function oidcListQueryCreate(flags: OidcListCliFlags): ListQuery | undefined {
  if (
    flags.pageSize === undefined &&
    flags.pageToken === undefined &&
    flags.sortBy === undefined &&
    flags.sortDirection === undefined
  )
    return undefined
  return {
    ...(flags.pageSize === undefined ? {} : { pageSize: Number(flags.pageSize) }),
    ...(flags.pageToken === undefined ? {} : { pageToken: flags.pageToken }),
    ...(flags.sortBy === undefined ? {} : { sortBy: flags.sortBy }),
    ...(flags.sortDirection === undefined ? {} : { sortDirection: flags.sortDirection }),
  }
}

function oidcIdFlag(brief: string) {
  return { brief, kind: "parsed" as const, parse: (value: string) => value, placeholder: "UUID" }
}

function oidcRealmIdFlag() {
  return { ...oidcIdFlag("Realm UUID"), optional: true as const }
}

function ifModifiedSinceFlag() {
  return {
    brief: "HTTP If-Modified-Since date",
    kind: "parsed" as const,
    optional: true as const,
    parse: (value: string) => value,
    placeholder: "HTTP-DATE",
  }
}

function oidcLifetimeFlag(brief: string) {
  return {
    brief,
    kind: "parsed" as const,
    parse: (value: string) => {
      const parsed = Number(value)
      if (!Number.isInteger(parsed)) throw new Error(`Expected an integer number of seconds for ${brief}.`)
      return parsed
    },
    placeholder: "SECONDS",
  }
}

function oidcTextFlag(brief: string) {
  return { brief, kind: "parsed" as const, parse: (value: string) => value, placeholder: "VALUE" }
}

function splitValues(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined) return fallback
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

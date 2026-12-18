import { Hono } from "hono"
import { type Result } from "#result"
import { accountServerAppCreate } from "../features/account/server/accountServerAppCreate.js"
import { directoryServerAppCreate } from "../features/directory/server/directoryServerAppCreate.js"
import type { MailDeliveryPort } from "../features/email/domain/mailDeliveryPort.js"
import { emailDeliveryCallbacksCreate } from "../features/email/server/emailDeliveryCallbacksCreate.js"
import type { EmailGeneratorServerConfiguration } from "../features/email/server/emailGeneratorServerConfiguration.js"
import { mailDevelopmentConfigurationCreate } from "../features/email/server/mailDevelopmentConfigurationCreate.js"
import { emailOtpSecurityNotificationLogCreate } from "../features/emailOtp/server/emailOtpSecurityNotificationLogCreate.js"
import { emailOtpServerAppCreate } from "../features/emailOtp/server/emailOtpServerAppCreate.js"
import { eventRealmTypeCount } from "../features/events/server/eventRealmTypeCount.js"
import { eventServerAppCreate } from "../features/events/server/eventServerAppCreate.js"
import type { ExternalIdentityProviderPorts } from "../features/externalIdentities/domain/externalIdentityProviderPort.js"
import { appleRelayMailDeliveryGuardCreate } from "../features/externalIdentities/server/appleRelayMailDeliveryGuardCreate.js"
import { externalIdentityServerAppCreate } from "../features/externalIdentities/server/externalIdentityServerAppCreate.js"
import { impersonationSecurityNotificationLogCreate } from "../features/impersonation/server/impersonationSecurityNotificationLogCreate.js"
import { impersonationServerAppCreate } from "../features/impersonation/server/impersonationServerAppCreate.js"
import { machineUserServerAppCreate } from "../features/machineUsers/server/machineUserServerAppCreate.js"
import { mcpServerAppCreate } from "../features/mcp/server/mcpServerAppCreate.js"
import { mfaServerAppCreate } from "../features/mfa/server/mfaServerAppCreate.js"
import { oidcServerAppCreate } from "../features/oidc/server/oidcServerAppCreate.js"
import type { OrganizationDomainDnsVerificationPort } from "../features/organizations/domain/organizationDomainDnsVerificationPort.js"
import { organizationServerAppCreate } from "../features/organizations/server/organizationServerAppCreate.js"
import { passkeyServerAppCreate } from "../features/passkeys/server/passkeyServerAppCreate.js"
import { passwordRegistrationRateLimitSecretValidate } from "../features/passwords/domain/passwordRegistrationRateLimitSecretValidate.js"
import type { PasswordWhatsappDeliveryPort } from "../features/passwords/domain/passwordWhatsappDeliveryPort.js"
import type { PasswordRecoveryDelivery } from "../features/passwords/public/passwordRecoveryDeliverySchema.js"
import type { PasswordRegistrationDelivery } from "../features/passwords/public/passwordRegistrationDeliverySchema.js"
import { passwordServerAppCreate } from "../features/passwords/server/passwordServerAppCreate.js"
import { projectServerAppCreate } from "../features/projects/server/projectServerAppCreate.js"
import { realmServerAppCreate } from "../features/realms/server/realmServerAppCreate.js"
import { sessionPasswordCreate } from "../features/sessions/actions/sessionPasswordCreate.js"
import type { SessionGeoLookupPort } from "../features/sessions/domain/sessionGeoLookupPort.js"
import { sessionBrowserModeOriginMiddlewareCreate } from "../features/sessions/server/sessionBrowserModeOriginMiddlewareCreate.js"
import { sessionGeoBackfillLifecycleCreate } from "../features/sessions/server/sessionGeoBackfillLifecycleCreate.js"
import { sessionServerAppCreate } from "../features/sessions/server/sessionServerAppCreate.js"
import { teamServerAppCreate } from "../features/teams/server/teamServerAppCreate.js"
import { userProfilePictureImport } from "../features/users/actions/userProfilePictureImport.js"
import { userProfilePictureCleanupRetryLifecycleCreate } from "../features/users/server/userProfilePictureCleanupRetryLifecycleCreate.js"
import { userServerAppCreate } from "../features/users/server/userServerAppCreate.js"
import type { WahaDeliveryPort } from "../features/waha/domain/wahaDeliveryPort.js"
import { wahaHealthCandidateRepositoryCreate } from "../features/waha/persistence/wahaHealthCandidateRepositoryCreate.js"
import { wahaSendAttemptRepositoryCreate } from "../features/waha/persistence/wahaSendAttemptRepositoryCreate.js"
import type { WahaConfiguration } from "../features/waha/server/wahaConfiguration.js"
import { wahaDeliveryPortCreate } from "../features/waha/server/wahaDeliveryPortCreate.js"
import { wahaHealthCandidateReaderCreate } from "../features/waha/server/wahaHealthCandidateReaderCreate.js"
import { wahaHealthPortCreate } from "../features/waha/server/wahaHealthPortCreate.js"
import { wahaHealthRefreshLifecycleCreate } from "../features/waha/server/wahaHealthRefreshLifecycleCreate.js"
import { wahaHealthRegistryCreate } from "../features/waha/server/wahaHealthRegistryCreate.js"
import { wahaSenderQuotaCreate } from "../features/waha/server/wahaSenderQuotaCreate.js"
import { wahaTextDeliveryCreate } from "../features/waha/server/wahaTextDeliveryCreate.js"
import { wahaUsageReaderCreate } from "../features/waha/server/wahaUsageReaderCreate.js"
import type { WhatsappOtpAvailabilityPort } from "../features/whatsappOtp/domain/whatsappOtpAvailabilityPort.js"
import type { WhatsappOtpUsagePort } from "../features/whatsappOtp/domain/whatsappOtpUsagePort.js"
import { whatsappOtpEventTypes } from "../features/whatsappOtp/events/whatsappOtpEventTypes.js"
import { whatsappOtpAvailabilityCreate } from "../features/whatsappOtp/server/whatsappOtpAvailabilityCreate.js"
import { whatsappOtpServerAppCreate } from "../features/whatsappOtp/server/whatsappOtpServerAppCreate.js"
import type { R2Configuration } from "../platform/configuration/r2ConfigurationSchema.js"
import { resultCreate } from "../platform/errors/resultCreate.js"
import { resultErrorCreate } from "../platform/errors/resultErrorCreate.js"
import { healthServerAppCreate } from "../platform/http/healthServerAppCreate.js"
import { httpServerDiagnosticsMiddlewareCreate } from "../platform/http/httpServerDiagnosticsMiddlewareCreate.js"
import { httpServerErrorHandlersInstall } from "../platform/http/httpServerErrorHandlersInstall.js"
import { uiStaticServerAppCreate } from "../platform/http/uiStaticServerAppCreate.js"
import { runtimeCreate } from "../platform/runtime/runtimeCreate.js"
import { systemSecretProductionValidate } from "../platform/secrets/systemSecretProductionValidate.js"
import { r2ObjectStorageCreate } from "../platform/storage/r2/r2ObjectStorageCreate.js"
import { storageDatabaseOpen } from "../platform/storage/storageDatabaseOpen.js"

type ServerApplicationCreateOptions = {
  readonly accountUiOrigin?: string
  readonly browserMode?: boolean
  readonly databasePath: string
  readonly emailGenerator?: EmailGeneratorServerConfiguration
  readonly externalIdentityProviderPorts?: ExternalIdentityProviderPorts
  readonly httpDiagnostics?: boolean
  readonly mailDelivery?: MailDeliveryPort
  readonly production?: boolean
  readonly systemSecret?: string
  readonly passkeyOrigins?: readonly string[]
  readonly passkeyRpId?: string
  readonly passkeyRpName?: string
  readonly publicOrigin?: string
  readonly r2Configuration?: R2Configuration
  readonly sessionGeoLookup?: SessionGeoLookupPort
  readonly sessionGeoBackfillIntervalMs?: number
  readonly clientIpResolve?: (request: Request) => string | undefined
  readonly trustedProxyAddresses?: readonly string[]
  readonly uiDirectory?: string
  readonly wahaConfiguration?: WahaConfiguration
  readonly wahaDeliveryPort?: WahaDeliveryPort
  readonly whatsappDelivery?: PasswordWhatsappDeliveryPort
  readonly whatsappAvailability?: WhatsappOtpAvailabilityPort
  readonly whatsappUsage?: WhatsappOtpUsagePort
  readonly organizationDomainVerificationPort?: OrganizationDomainDnsVerificationPort
  readonly onRecoveryToken?: (delivery: PasswordRecoveryDelivery) => void
  readonly onVerificationToken?: (delivery: PasswordRegistrationDelivery) => void
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
}

export function serverApplicationCreate(
  options: ServerApplicationCreateOptions,
): Result<Hono & { readonly stop: () => void }> {
  if (options.production === true && (options.mailDelivery === undefined || options.emailGenerator === undefined)) {
    return resultErrorCreate(
      "serverApplicationCreate",
      "Production requires configured email delivery and email generator.",
    )
  }
  if (options.production === true) {
    const productionSystemSecret = systemSecretProductionValidate(options.systemSecret)
    if (!productionSystemSecret.success) return productionSystemSecret
  }
  const whatsappConfigurationEnabled = (options.wahaConfiguration?.endpoints.length ?? 0) > 0
  if (whatsappConfigurationEnabled) {
    const rateLimitSecret = passwordRegistrationRateLimitSecretValidate(options.systemSecret)
    if (!rateLimitSecret.success) return rateLimitSecret
  }
  const database = storageDatabaseOpen(options.databasePath, options.runtime)
  if (!database.success) return database
  const publicOrigin = options.publicOrigin ?? "http://127.0.0.1:3000"
  const accountUiOrigin = options.accountUiOrigin ?? (options.production === true ? undefined : publicOrigin)
  const r2Configuration = options.r2Configuration
  const profilePictureStorage = r2Configuration === undefined ? undefined : r2ObjectStorageCreate(r2Configuration)
  const profilePictureImport =
    profilePictureStorage === undefined || r2Configuration === undefined
      ? undefined
      : (input: { readonly pictureUrl: string; readonly realmId: string; readonly userId: string }) =>
          userProfilePictureImport({
            database: database.data,
            publicOrigin: r2Configuration.publicOrigin,
            sourceUrl: input.pictureUrl,
            storage: profilePictureStorage,
            realmId: input.realmId,
            userId: input.userId,
          })
  const profilePictureCleanupLifecycle =
    profilePictureStorage === undefined
      ? undefined
      : userProfilePictureCleanupRetryLifecycleCreate({
          database: database.data,
          publicOrigin: r2Configuration?.publicOrigin,
          storage: profilePictureStorage,
        })
  void profilePictureCleanupLifecycle?.start()
  const sessionGeoLifecycle =
    options.sessionGeoLookup === undefined
      ? undefined
      : sessionGeoBackfillLifecycleCreate({
          database: database.data,
          ...(options.sessionGeoBackfillIntervalMs === undefined
            ? {}
            : { intervalMs: options.sessionGeoBackfillIntervalMs }),
          lookup: options.sessionGeoLookup,
        })
  void sessionGeoLifecycle?.start().then(
    (started) => {
      if (!started.success) console.error(started.errorMessage)
    },
    () => console.error("The session geo backfill failed."),
  )
  const passkeyRpId = options.passkeyRpId ?? new URL(publicOrigin).hostname
  const mailConfiguration =
    options.mailDelivery === undefined || options.emailGenerator === undefined
      ? mailDevelopmentConfigurationCreate(publicOrigin)
      : { mailDelivery: options.mailDelivery, emailGenerator: options.emailGenerator }
  const mailDelivery = appleRelayMailDeliveryGuardCreate({
    database: database.data,
    inner: mailConfiguration.mailDelivery,
  })
  const emailDeliveryCallbacks = emailDeliveryCallbacksCreate({
    emailGenerator: mailConfiguration.emailGenerator,
    mailDelivery,
    publicOrigin,
  })
  const application = new Hono()
  const diagnosticsEnabled = options.httpDiagnostics ?? options.production === true
  httpServerErrorHandlersInstall(application)
  application.use("*", httpServerDiagnosticsMiddlewareCreate({ enabled: diagnosticsEnabled }))
  application.use("*", sessionBrowserModeOriginMiddlewareCreate({ browserMode: options.browserMode, publicOrigin }))
  const wahaRepository = wahaHealthCandidateRepositoryCreate(database.data.db)
  const wahaSendAttemptRepository = wahaSendAttemptRepositoryCreate(database.data.db)
  const wahaCandidateReader = wahaHealthCandidateReaderCreate({
    repository: wahaRepository,
    ...(options.wahaConfiguration === undefined
      ? {}
      : {
          quota: wahaSenderQuotaCreate({
            configuration: options.wahaConfiguration,
            sendAttempts: wahaSendAttemptRepository,
          }),
        }),
  })
  const whatsappAvailability =
    options.whatsappAvailability ??
    whatsappOtpAvailabilityCreate({
      configuration: options.wahaConfiguration,
      database: database.data,
      reader: wahaCandidateReader,
      runtime: options.runtime,
    })
  const whatsappUsage =
    options.whatsappUsage ??
    wahaUsageReaderCreate({
      ...(options.wahaConfiguration === undefined ? {} : { configuration: options.wahaConfiguration }),
      repository: wahaRepository,
      requestedCountGet: (realmId, since) =>
        eventRealmTypeCount(database.data, realmId, whatsappOtpEventTypes.requested, since),
      ...(options.runtime === undefined ? {} : { runtime: options.runtime }),
      sendAttempts: wahaSendAttemptRepository,
    })
  const wahaRegistry =
    options.wahaConfiguration === undefined || options.wahaConfiguration.endpoints.length === 0
      ? undefined
      : wahaHealthRegistryCreate({
          configuration: options.wahaConfiguration,
          healthPort: wahaHealthPortCreate({ configuration: options.wahaConfiguration }),
          repository: wahaRepository,
          runtime: options.runtime,
        })
  const wahaHealthLifecycle =
    wahaRegistry === undefined || options.wahaConfiguration === undefined
      ? undefined
      : wahaHealthRefreshLifecycleCreate({
          intervalMs: options.wahaConfiguration.refreshIntervalMs,
          refresh: wahaRegistry.refresh,
        })
  const whatsappDelivery =
    options.whatsappDelivery ??
    (wahaRegistry === undefined || options.wahaConfiguration === undefined
      ? undefined
      : wahaTextDeliveryCreate({
          configuration: options.wahaConfiguration,
          deliveryPort:
            options.wahaDeliveryPort ?? wahaDeliveryPortCreate({ configuration: options.wahaConfiguration }),
          healthRegistry: wahaRegistry,
          recipientHashSecret: options.systemSecret,
          repository: wahaRepository,
          runtime: options.runtime,
          sendAttempts: wahaSendAttemptRepository,
        }))
  application.route("/", healthServerAppCreate())
  application.route(
    "/",
    realmServerAppCreate({
      database: database.data,
      publicOrigin,
      systemSecret: options.systemSecret,
    }),
  )
  application.route("/", sessionServerAppCreate({ database: database.data, publicOrigin }))
  application.route("/", accountServerAppCreate({ database: database.data, publicOrigin }))
  application.route(
    "/",
    emailOtpServerAppCreate({
      browserMode: options.browserMode,
      clientIpResolve:
        options.clientIpResolve === undefined ? undefined : (context) => options.clientIpResolve?.(context.req.raw),
      database: database.data,
      onDelivery: emailDeliveryCallbacks?.onOtpDelivery,
      onSecurityNotification: emailOtpSecurityNotificationLogCreate(),
      rateLimitSecret: options.systemSecret,
      trustedProxyAddresses: options.trustedProxyAddresses,
    }),
  )
  application.route(
    "/",
    whatsappOtpServerAppCreate({
      browserMode: options.browserMode,
      clientIpResolve:
        options.clientIpResolve === undefined ? undefined : (context) => options.clientIpResolve?.(context.req.raw),
      database: database.data,
      delivery: whatsappDelivery,
      publicOrigin,
      rateLimitSecret: options.systemSecret,
      trustedProxyAddresses: options.trustedProxyAddresses,
      availability: whatsappAvailability,
      usage: whatsappUsage,
    }),
  )
  application.route(
    "/",
    externalIdentityServerAppCreate({
      accountUiOrigin,
      allowDevelopmentFallback: options.production !== true,
      browserMode: options.browserMode,
      database: database.data,
      profilePictureImport,
      providerPorts: options.externalIdentityProviderPorts,
      publicOrigin,
      systemSecret: options.systemSecret,
    }),
  )
  application.route(
    "/",
    passkeyServerAppCreate({
      browserMode: options.browserMode,
      database: database.data,
      origins: options.passkeyOrigins ?? [publicOrigin],
      publicOrigin,
      rpId: passkeyRpId,
      rpName: options.passkeyRpName ?? "Authworks",
    }),
  )
  application.route(
    "/",
    organizationServerAppCreate({
      database: database.data,
      domainVerificationPort: options.organizationDomainVerificationPort,
      onInvitationDelivery: emailDeliveryCallbacks?.onInvitationDelivery,
      publicOrigin,
      systemSecret: options.systemSecret,
    }),
  )
  application.route("/", directoryServerAppCreate({ database: database.data, publicOrigin }))
  application.route("/", teamServerAppCreate({ database: database.data, publicOrigin }))
  application.route(
    "/",
    projectServerAppCreate({ database: database.data, publicOrigin, systemSecret: options.systemSecret }),
  )
  application.route(
    "/",
    oidcServerAppCreate({ database: database.data, publicOrigin, systemSecret: options.systemSecret }),
  )
  application.route(
    "/",
    machineUserServerAppCreate({ database: database.data, publicOrigin, systemSecret: options.systemSecret }),
  )
  application.route("/", mcpServerAppCreate({ database: database.data }))
  application.route(
    "/",
    impersonationServerAppCreate({
      database: database.data,
      onSecurityNotification: impersonationSecurityNotificationLogCreate(),
      publicOrigin,
    }),
  )
  application.route(
    "/",
    mfaServerAppCreate({
      allowDevelopmentFallback: options.production !== true,
      browserMode: options.browserMode,
      database: database.data,
      encryptionSecret: options.systemSecret,
      onEmailOtpDelivery: emailDeliveryCallbacks?.onMfaEmailOtpDelivery,
      publicOrigin,
      systemSecret: options.systemSecret,
    }),
  )
  application.route(
    "/",
    userServerAppCreate({
      clientIpResolve:
        options.clientIpResolve === undefined ? undefined : (context) => options.clientIpResolve?.(context.req.raw),
      database: database.data,
      onEmailAddressVerificationDelivery: emailDeliveryCallbacks?.onEmailAddressVerificationDelivery,
      onEmailChangeDelivery: emailDeliveryCallbacks?.onEmailChangeDelivery,
      onEmailChangeNotification: emailDeliveryCallbacks?.onEmailChangeNotification,
      publicOrigin,
      profilePicturePublicOrigin: options.r2Configuration?.publicOrigin,
      profilePictureStorage,
      rateLimitSecret: options.systemSecret,
      systemSecret: options.systemSecret,
    }),
  )
  application.route(
    "/",
    eventServerAppCreate({ database: database.data, publicOrigin, systemSecret: options.systemSecret }),
  )
  application.route(
    "/",
    passwordServerAppCreate({
      browserMode: options.browserMode,
      clientIpResolve:
        options.clientIpResolve === undefined ? undefined : (context) => options.clientIpResolve?.(context.req.raw),
      database: database.data,
      publicOrigin,
      sessionCreate: sessionPasswordCreate(),
      systemSecret: options.systemSecret,
      onRecoveryToken: options.onRecoveryToken ?? emailDeliveryCallbacks?.onRecoveryToken,
      onVerificationToken: options.onVerificationToken ?? emailDeliveryCallbacks?.onVerificationToken,
      rateLimitSecret: options.systemSecret,
      trustedProxyAddresses: options.trustedProxyAddresses,
      whatsappDelivery,
      whatsappAvailability,
    }),
  )
  application.route("/", uiStaticServerAppCreate({ production: options.production, uiDirectory: options.uiDirectory }))
  let stopped = false
  const stop = (): void => {
    if (stopped) return
    stopped = true
    profilePictureCleanupLifecycle?.stop()
    sessionGeoLifecycle?.stop()
    wahaHealthLifecycle?.stop()
    database.data.close()
  }
  const serverApplication = Object.assign(application, { stop })
  void wahaHealthLifecycle?.start().then(
    (started) => {
      if (!started.success) console.error(started.errorMessage)
    },
    () => console.error("The WAHA health refresh failed."),
  )
  return resultCreate(serverApplication)
}

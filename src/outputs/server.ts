import { serverApplicationCreate } from "../compositions/serverApplicationCreate.js"
import { mailTransportConfigurationParse } from "../features/email/server/mailTransportConfigurationParse.js"
import { smtpMailDeliveryPortCreate } from "../features/email/server/smtpMailDeliveryPortCreate.js"
import { sessionIpApiLookupCreate } from "../features/sessions/domain/sessionIpApiLookupCreate.js"
import { sessionGeoConfigurationParse } from "../features/sessions/server/sessionGeoConfigurationParse.js"
import { wahaConfigurationParse } from "../features/waha/server/wahaConfigurationParse.js"
import { configurationParse } from "../platform/configuration/configurationParse.js"
import { r2ConfigurationParse } from "../platform/configuration/r2ConfigurationParse.js"
import { serverFatalHandlersInstall } from "./serverFatalHandlersInstall.js"

export function serverListen(): void {
  serverFatalHandlersInstall()
  const parsed = configurationParse({
    databasePath: process.env.AUTHWORKS_DATABASE_PATH ?? process.env.DATABASE_PATH,
    host: process.env.AUTHWORKS_HOST ?? process.env.HOST,
    nodeEnv: Bun.env.NODE_ENV,
    port: process.env.AUTHWORKS_PORT ?? process.env.PORT,
    publicOrigin: process.env.AUTHWORKS_PUBLIC_ORIGIN ?? process.env.PUBLIC_ORIGIN ?? "http://127.0.0.1:3000",
    trustedProxyAddresses: process.env.AUTHWORKS_TRUSTED_PROXY_ADDRESSES,
  })
  if (!parsed.success) {
    console.error(parsed.errorMessage)
    process.exit(1)
  }

  const mailConfiguration = mailTransportConfigurationParse(process.env, parsed.data.publicOrigin)
  if (!mailConfiguration.success) {
    console.error(mailConfiguration.errorMessage)
    process.exit(1)
  }

  const wahaConfiguration = wahaConfigurationParse(process.env)
  if (!wahaConfiguration.success) {
    console.error(wahaConfiguration.errorMessage)
    process.exit(1)
  }

  const sessionGeoConfiguration = sessionGeoConfigurationParse(process.env)
  if (!sessionGeoConfiguration.success) {
    console.error(sessionGeoConfiguration.errorMessage)
    process.exit(1)
  }

  const r2Configuration = r2ConfigurationParse(process.env)
  if (!r2Configuration.success) {
    console.error(r2Configuration.errorMessage)
    process.exit(1)
  }

  if (parsed.data.nodeEnv !== "production" && (process.env.AUTHWORKS_SYSTEM_SECRET ?? "").trim().length === 0)
    console.warn(
      "AUTHWORKS_SYSTEM_SECRET is unset: password login and registration IP rate limiting is disabled in this environment.",
    )

  const directPeerAddressByRequest = new WeakMap<Request, string>()
  const created = serverApplicationCreate({
    browserMode: true,
    clientIpResolve: (request) => directPeerAddressByRequest.get(request),
    accountUiOrigin: parsed.data.accountUiOrigin,
    databasePath: parsed.data.databasePath,
    emailGenerator: mailConfiguration.data?.emailGenerator,
    httpDiagnostics: true,
    mailDelivery:
      mailConfiguration.data === undefined ? undefined : smtpMailDeliveryPortCreate(mailConfiguration.data.smtp),
    production: parsed.data.nodeEnv === "production",
    publicOrigin: parsed.data.publicOrigin,
    r2Configuration: r2Configuration.data,
    sessionGeoLookup:
      sessionGeoConfiguration.data === undefined
        ? undefined
        : sessionIpApiLookupCreate({ baseUrl: sessionGeoConfiguration.data.baseUrl }),
    systemSecret: process.env.AUTHWORKS_SYSTEM_SECRET,
    trustedProxyAddresses: parsed.data.trustedProxyAddresses,
    wahaConfiguration: wahaConfiguration.data,
  })
  if (!created.success) {
    console.error(created.errorMessage)
    process.exit(1)
  }

  Bun.serve({
    fetch: (request, server) => {
      const directPeerAddress = server.requestIP(request)?.address
      if (directPeerAddress !== undefined) directPeerAddressByRequest.set(request, directPeerAddress)
      return created.data.fetch(request)
    },
    hostname: parsed.data.host,
    port: parsed.data.port,
  })
  console.info(
    `authworks listening on ${parsed.data.host}:${parsed.data.port} (pid ${process.pid}, origin ${parsed.data.publicOrigin})`,
  )
}

if (import.meta.main) serverListen()

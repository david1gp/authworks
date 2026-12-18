import { errorLogDetailsCreate } from "../platform/errors/errorLogDetailsCreate.js"

/** Installs fatal-error handlers so an unexpected server crash is recorded, with stack and cause, in server.log. */
export function serverFatalHandlersInstall(): void {
  process.on("uncaughtException", (error) => {
    console.error({ event: "authworks.server.uncaught-exception", ...errorLogDetailsCreate(error) })
    process.exit(1)
  })
  process.on("unhandledRejection", (reason) => {
    console.error({ event: "authworks.server.unhandled-rejection", ...errorLogDetailsCreate(reason) })
    process.exit(1)
  })
}

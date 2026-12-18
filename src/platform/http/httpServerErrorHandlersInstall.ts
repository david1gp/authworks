import type { Hono } from "hono"
import { httpServerNotFoundCreate } from "./httpServerNotFoundCreate.js"
import { httpServerOnErrorCreate } from "./httpServerOnErrorCreate.js"

/** Installs JSON error and not-found handlers on the root application. */
export function httpServerErrorHandlersInstall(application: Hono): void {
  application.onError(httpServerOnErrorCreate())
  application.notFound(httpServerNotFoundCreate())
}

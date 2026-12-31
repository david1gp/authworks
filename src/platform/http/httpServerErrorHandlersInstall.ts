import type { Hono } from "hono"
import { httpServerNotFoundCreate } from "./httpServerNotFoundCreate.js"
import { httpServerOnErrorCreate } from "./httpServerOnErrorCreate.js"

export function httpServerErrorHandlersInstall(application: Hono): void {
  application.onError(httpServerOnErrorCreate())
  application.notFound(httpServerNotFoundCreate())
}

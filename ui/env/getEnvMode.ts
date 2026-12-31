import { type EnvMode, envMode } from "./envMode.js"

export function getEnvMode(fallback: EnvMode = envMode.production): EnvMode {
  if (typeof process !== "undefined" && process.env?.ENV_MODE) {
    return process.env.ENV_MODE as EnvMode
  }
  if (typeof process !== "undefined" && process.env?.NODE_ENV) {
    return process.env.NODE_ENV as EnvMode
  }
  if (typeof import.meta !== "undefined" && import.meta.env?.MODE) {
    return import.meta.env.MODE as EnvMode
  }
  return fallback
}

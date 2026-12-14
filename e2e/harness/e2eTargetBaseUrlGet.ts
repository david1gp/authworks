import { e2eTargetRequire } from "./e2eTargetResolve.js"

/**
 * Fail-closed base-URL reader. Delegates to the single target resolver, so an
 * an unset target defaults to local; an empty or unknown target throws before any request.
 */
export function e2eTargetBaseUrlGet(environment: Readonly<Record<string, string | undefined>> = process.env): string {
  return e2eTargetRequire(environment).baseUrl
}

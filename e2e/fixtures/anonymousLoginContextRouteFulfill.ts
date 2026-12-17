import type { Route } from "@playwright/test"
import { anonymousSessionCurrentFixture } from "./anonymousSessionCurrentFixture.js"
import { loginPasswordPolicyFixture } from "./loginPasswordPolicyFixture.js"

/**
 * Answers the requests every signed-out login/consent page makes besides its own flow (current session, current
 * user and its organizations -> 401, password policy). The mocked sign-in does not establish a real session, so
 * the page the login resumes into sees an anonymous browser. Returns `undefined` for any other path.
 */
export function anonymousLoginContextRouteFulfill(route: Route, pathname: string): Promise<void> | undefined {
  if (/^\/realms\/[^/]+\/(?:sessions\/current|me|me\/organizations)$/.test(pathname))
    return route.fulfill({ json: anonymousSessionCurrentFixture.body, status: 401 })
  if (/^\/realms\/[^/]+\/password-policy$/.test(pathname))
    return route.fulfill({ json: loginPasswordPolicyFixture.body })
  return undefined
}

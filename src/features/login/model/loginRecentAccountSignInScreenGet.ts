import type { LoginPrimaryMethod } from "./loginPrimaryMethodsGet.js"
import type { LoginRecentAccount } from "./loginRecentAccountSchema.js"
import type { LoginScreen } from "./loginScreenSchema.js"

/**
 * Screen on which a remembered account can sign in again from the start, or `undefined` when its method cannot
 * be restarted with the account's name (an external provider is not remembered) or is no longer offered.
 */
export function loginRecentAccountSignInScreenGet(
  authenticationMethod: LoginRecentAccount["authenticationMethod"],
  methods: readonly LoginPrimaryMethod[],
): LoginScreen | undefined {
  if (authenticationMethod === "external_identity") return undefined
  const screen =
    authenticationMethod === "email_otp"
      ? "email-otp"
      : authenticationMethod === "whatsapp_otp"
        ? "whatsapp-otp"
        : authenticationMethod
  return methods.includes(screen) ? screen : undefined
}

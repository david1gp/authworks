import { expect, type Page } from "@playwright/test"
import type { CDPSession } from "playwright-core"

export type LiveVirtualAuthenticator = {
  /** Number of resident credentials currently stored on the virtual authenticator. */
  readonly credentialCount: () => Promise<number>
  /** Removes every credential from the authenticator, as if the user had a different device. */
  readonly credentialsClear: () => Promise<void>
  /** Resolves the next time the authenticator signs an assertion (a successful sign-in ceremony). */
  readonly nextAssertion: () => Promise<void>
  /** Resolves the next time the authenticator stores a new credential (a successful registration). */
  readonly nextCredentialAdded: () => Promise<void>
  /** Largest signature counter over the stored credentials; grows on every assertion. */
  readonly signCountMax: () => Promise<number>
  readonly remove: () => Promise<void>
}

/**
 * Attaches a CTAP2 internal virtual authenticator (resident keys, verified user) to the page through CDP,
 * the same configuration as zitadel `apps/login/acceptance/tests/passkey.ts`, so WebAuthn ceremonies
 * complete without a prompt.
 */
export async function liveVirtualAuthenticatorAdd(page: Page): Promise<LiveVirtualAuthenticator> {
  const cdp: CDPSession = await page.context().newCDPSession(page)
  await cdp.send("WebAuthn.enable", { enableUI: false })
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      automaticPresenceSimulation: true,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      protocol: "ctap2",
      transport: "internal",
    },
  })
  const eventOnce = (event: "WebAuthn.credentialAdded" | "WebAuthn.credentialAsserted"): Promise<void> =>
    new Promise<void>((resolve) => {
      const listener = () => {
        cdp.off(event, listener)
        resolve()
      }
      cdp.on(event, listener)
    })
  const credentials = async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials
  return {
    credentialCount: async () => (await credentials()).length,
    credentialsClear: async () => {
      await cdp.send("WebAuthn.clearCredentials", { authenticatorId })
      expect(await credentials()).toHaveLength(0)
    },
    nextAssertion: () => eventOnce("WebAuthn.credentialAsserted"),
    nextCredentialAdded: () => eventOnce("WebAuthn.credentialAdded"),
    remove: async () => {
      await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId })
    },
    signCountMax: async () => Math.max(0, ...(await credentials()).map((credential) => credential.signCount)),
  }
}

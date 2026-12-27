import { useLocation, useNavigate } from "@solidjs/router"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { loginChallengeTokenSelect } from "../model/loginChallengeTokenSelect.js"
import { loginEmailOtpChallengeIdSelect } from "../model/loginEmailOtpChallengeIdSelect.js"
import { loginInteractionHandleSelect } from "../model/loginInteractionHandleSelect.js"
import { loginInteractionResumeUrlCreate } from "../model/loginInteractionResumeUrlCreate.js"
import { loginPathResolve } from "../model/loginPathResolve.js"
import { loginPostAuthDestinationResolve } from "../model/loginPostAuthDestinationResolve.js"
import type { LoginDiscovery } from "./loginAdapter.js"
import { loginApiCreate } from "./loginApiCreate.js"
import { loginPageStateCreate } from "./loginPageStateCreate.js"
import { loginProductionAdapterCreate } from "./loginProductionAdapterCreate.js"
import { loginProductionReturnPathResolve } from "./loginProductionReturnPathResolve.js"

const loginBasePath = "/login"

/** Wires the hosted login to real browser APIs, runtime realm discovery, and interaction resume. */
export function loginProductionStateCreate() {
  const location = useLocation()
  const navigate = useNavigate()
  const discovery = createSignalObject<LoginDiscovery | undefined>(undefined)
  const api = loginApiCreate({ baseUrl: window.location.origin })
  const search = () => new URLSearchParams(location.search)
  const interactionHandle = () => loginInteractionHandleSelect(search().get("interaction"))
  const mfaChallengeToken = () => loginChallengeTokenSelect(search().get("mfa_challenge"))
  const explicitReturn = () => search().get("return_to")
  const returnPathAsync = async () => {
    // Resolve once after authentication. A slow lookup must not block navigation, and
    // a later attempt must not be held behind a request that never finishes.
    return loginProductionReturnPathResolve({
      returnTo: explicitReturn(),
      destinationResolve: () => {
        const realmId = discovery.get()?.organization.realmId
        if (realmId === undefined) return Promise.resolve(undefined)
        return loginPostAuthDestinationResolve({ api, organizationId: discovery.get()?.organization.id, realmId })
      },
    })
  }

  const adapter = loginProductionAdapterCreate({
    api,
    discovery: discovery.get,
    discoverySet: discovery.set,
    domain: window.location.hostname,
    interactionHandle,
    returnTo: explicitReturn,
    interactionResume: () => {
      const handle = interactionHandle()
      if (handle === undefined) {
        void returnPathAsync().then((destination) => window.location.assign(destination))
        return
      }
      window.location.assign(loginInteractionResumeUrlCreate(handle, explicitReturn()))
    },
  })

  const page = loginPageStateCreate({
    adapter,
    basePath: loginBasePath,
    clearToken: () => {
      const next = new URL(window.location.href)
      next.searchParams.delete("token")
      window.history.replaceState(window.history.state, "", `${next.pathname}${next.search}${next.hash}`)
    },
    mfaChallengeRequired: () => true,
    navigate: (path, navigateOptions) => navigate(`${path}${window.location.search}`, navigateOptions),
    initialMfaChallengeToken: mfaChallengeToken,
    initialEmailOtpChallengeId: () =>
      loginEmailOtpChallengeIdSelect(new URLSearchParams(window.location.search).get("challenge_id")),
    initialProviderId: () => loginPathResolve(location.pathname, loginBasePath)?.providerId,
    initialProviderSubroute: () => loginPathResolve(location.pathname, loginBasePath)?.providerSubroute,
    initialMfaSetupUnavailable: () =>
      loginPathResolve(location.pathname, loginBasePath)?.state === "mfa-setup-unavailable",
    recoveryResetInitialStep: () => ((search().get("token") ?? "").length === 0 ? "invalid-link" : "ready"),
    recoveryToken: () => search().get("token") ?? "",
    screen: () => loginPathResolve(location.pathname, loginBasePath)?.screen ?? "unsupported",
    verificationToken: () => search().get("token") ?? "",
  })
  const initialSearch = new URLSearchParams(window.location.search)
  const seededChallengeToken = loginChallengeTokenSelect(initialSearch.get("mfa_challenge"))
  if (seededChallengeToken !== undefined)
    // The forced-enrollment screen is only linked to with an enrollment challenge (external identity sign-in).
    adapter.mfaChallengeTokenSet?.(
      seededChallengeToken,
      loginPathResolve(location.pathname, loginBasePath)?.screen === "mfa-enroll" ? "enroll" : undefined,
    )
  if (initialSearch.has("challenge_id")) {
    // The emailed code step seeds its challenge id into page state above; drop it from the URL so it is not
    // carried into history or later navigations.
    const next = new URL(window.location.href)
    next.searchParams.delete("challenge_id")
    window.history.replaceState(window.history.state, "", `${next.pathname}${next.search}${next.hash}`)
  }
  if (initialSearch.has("mfa_challenge")) {
    // The challenge token is seeded into page state above, so drop it from the URL immediately.
    // Keeping a bearer MFA token in history, logs, or later navigations would only widen exposure.
    const next = new URL(window.location.href)
    next.searchParams.delete("mfa_challenge")
    window.history.replaceState(window.history.state, "", `${next.pathname}${next.search}${next.hash}`)
  }
  return page
}

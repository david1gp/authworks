import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { Match, Show, Switch } from "solid-js"
import { Button } from "#ui/interactive/button/Button.jsx"
import { LoaderShuffle4Dots } from "#ui/static/loaders/LoaderShuffle4Dots.jsx"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { LoginNoticePanel } from "../../login/ui/LoginNoticePanel.js"
import { LoginPanelHeader } from "../../login/ui/LoginPanelHeader.js"
import { LoginSubmitButton } from "../../login/ui/LoginSubmitButton.js"
import { OidcConsentRequestSummary } from "./OidcConsentRequestSummary.js"
import type { OidcConsentProductionState } from "./oidcConsentProductionStateCreate.js"

/** Renders the production application-consent request inside either the login frame or the focus shell. */
export function OidcConsentProductionView(props: { readonly state: OidcConsentProductionState }) {
  const state = props.state
  return (
    <Switch>
      <Match when={state.status() === "loading"}>
        <div class="grid justify-items-center gap-3 py-6" role="status">
          <LoaderShuffle4Dots />
          <p class="text-base font-medium">{messageTranslate("common.loading")}</p>
        </div>
      </Match>
      <Match when={state.status() === "missing"}>
        <LoginNoticePanel
          actionLabel={messageTranslate("common.signIn")}
          description={messageTranslate("oidc.consent.missingDescription")}
          kind="error"
          onAction={state.signIn}
          title={messageTranslate("oidc.consent.missingTitle")}
        />
      </Match>
      <Match when={state.status() === "unauthenticated"}>
        <LoginNoticePanel
          actionLabel={messageTranslate("common.signIn")}
          description={messageTranslate("oidc.consent.signInDescription")}
          kind="error"
          onAction={state.signIn}
          title={messageTranslate("oidc.consent.signInTitle")}
        />
      </Match>
      <Match when={state.status() === "invalid"}>
        <LoginNoticePanel
          actionLabel={messageTranslate("common.signIn")}
          description={messageTranslate("oidc.consent.expiredDescription")}
          kind="error"
          onAction={state.signIn}
          title={messageTranslate("oidc.consent.expiredTitle")}
        />
      </Match>
      <Match when={state.status() === "ready"}>
        <Show when={state.details()}>
          {(loaded) => (
            <section aria-labelledby="consent-title">
              <LoginPanelHeader
                description={messageTranslate("oidc.consent.description", { client: loaded().client_name })}
                headingId="consent-title"
                title={loaded().client_name}
              />
              <div class="mt-4 grid gap-4">
                <OidcConsentRequestSummary
                  clientId={loaded().client_id}
                  clientIdLabel={messageTranslate("oidc.consent.clientId")}
                  redirectDescription={messageTranslate("oidc.consent.redirectDescription", {
                    redirectUri: loaded().redirect_uri,
                  })}
                  redirectUri={loaded().redirect_uri}
                  redirectUriLabel={messageTranslate("oidc.consent.redirectUri")}
                  scopeTitle={messageTranslate("oidc.consent.scopeTitle")}
                  scopes={state.scopes().map((scope) => scope.label)}
                />
                <div class="grid gap-2">
                  <LoginSubmitButton
                    disabled={state.deciding() !== undefined}
                    icon={mdiCheckCircle}
                    label={messageTranslate("oidc.consent.approve")}
                    onClick={() => void state.approve()}
                    pending={state.deciding() === "approve"}
                    pendingLabel={messageTranslate("oidc.consent.approving")}
                    type="button"
                  />
                  <Button
                    class="h-10 w-full rounded-control border-line px-4 py-0"
                    disabled={state.deciding() !== undefined}
                    onClick={() => void state.deny()}
                    type="button"
                    variant="outline"
                  >
                    {state.deciding() === "deny"
                      ? messageTranslate("oidc.consent.denying")
                      : messageTranslate("oidc.consent.deny")}
                  </Button>
                </div>
              </div>
            </section>
          )}
        </Show>
      </Match>
    </Switch>
  )
}

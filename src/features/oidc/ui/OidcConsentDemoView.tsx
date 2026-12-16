import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { Match, Switch } from "solid-js"
import { ButtonIcon } from "#ui/interactive/button/ButtonIcon.jsx"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionFocusShell } from "../../../ui/production/ProductionFocusShell.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import { loginPrimaryButtonClass } from "../../login/ui/loginPrimaryButtonClass.js"
import { OidcConsentRequestSummary } from "./OidcConsentRequestSummary.js"
import type { oidcConsentDemoStateCreate } from "./oidcConsentDemoStateCreate.js"

export function OidcConsentDemoView(props: { readonly state: ReturnType<typeof oidcConsentDemoStateCreate> }) {
  return (
    <ProductionFocusShell title={messageTranslate("shell.nav.applicationConsent")}>
      <Switch>
        <Match when={props.state.selectedState() === "loading"}>
          <ProductionStatePanel state="loading" />
        </Match>
        <Match when={props.state.selectedState() === "error"}>
          <ProductionStatePanel detail={messageTranslate("demo.consent.error")} state="error" />
        </Match>
        <Match when={props.state.selectedState() === "expired"}>
          <ProductionStatePanel
            detail={messageTranslate("demo.consent.expired")}
            state="inaccessible"
            title={messageTranslate("demo.consent.expiredTitle")}
          />
        </Match>
        <Match when={props.state.outcome() === "approved"}>
          <div class="grid gap-3">
            <p class="text-sm">{messageTranslate("demo.consent.approved")}</p>
            <a class="text-sm font-medium text-accent hover:underline" href="/demo">
              {messageTranslate("common.back")}
            </a>
          </div>
        </Match>
        <Match when={props.state.outcome() === "declined"}>
          <div class="grid gap-3">
            <p class="text-sm">{messageTranslate("demo.consent.declined")}</p>
            <a class="text-sm font-medium text-accent hover:underline" href="/demo">
              {messageTranslate("common.back")}
            </a>
          </div>
        </Match>
        <Match when={true}>
          <section aria-labelledby="consent-application" class="grid gap-4">
            <div>
              <h2 class="text-base font-semibold" id="consent-application">
                {props.state.fixture().applicationName}
              </h2>
              <p class="mt-1 text-sm text-muted-foreground">
                {messageTranslate("demo.consent.requestDescription", {
                  application: props.state.fixture().applicationName,
                })}
              </p>
            </div>
            <OidcConsentRequestSummary
              clientId={props.state.fixture().clientId}
              clientIdLabel={messageTranslate("demo.consent.clientId")}
              redirectDescription={messageTranslate("demo.consent.redirectDescription", {
                redirectUri: props.state.fixture().redirectUri,
              })}
              redirectUri={props.state.fixture().redirectUri}
              redirectUriLabel={messageTranslate("demo.consent.redirectUri")}
              scopeTitle={messageTranslate("demo.consent.scopeTitle")}
              scopes={props.state.fixture().scopes}
            />
            <div class="grid grid-cols-2 gap-2">
              <ButtonIcon
                class="h-10 w-full rounded-control border-line px-4 py-0"
                icon={mdiCancel}
                onClick={props.state.consentDecline}
                variant="outline"
              >
                {messageTranslate("common.decline")}
              </ButtonIcon>
              <ButtonIcon
                class={loginPrimaryButtonClass}
                icon={mdiCheckCircle}
                onClick={props.state.consentApprove}
                variant="none"
              >
                {messageTranslate("common.continue")}
              </ButtonIcon>
            </div>
          </section>
        </Match>
      </Switch>
    </ProductionFocusShell>
  )
}

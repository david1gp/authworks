import { Errored, Match, Show, Switch } from "solid-js"
import { AuthenticatedPageHeader } from "../authenticated/AuthenticatedPageHeader.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { ProductionAuthenticatedShell } from "./ProductionAuthenticatedShell.js"
import { ProductionFocusShell } from "./ProductionFocusShell.js"
import { ProductionRouteContent } from "./ProductionRouteContent.js"
import { ProductionStatePanel } from "./ProductionStatePanel.js"
import { productionErrorBoundaryLog } from "./productionErrorBoundaryLog.js"
import type { productionRouteAppStateCreate } from "./productionRouteAppStateCreate.js"

// Everything except the hosted login screen. Loaded lazily by ProductionRouteApp so /login does not download
// the admin, account, invitation, and consent adapters.
export function ProductionAuthenticatedRouteApp(props: {
  readonly state: ReturnType<typeof productionRouteAppStateCreate>
}) {
  const state = props.state
  return (
    <Show
      when={state.screen()}
      fallback={
        <ProductionFocusShell title={messageTranslate("shell.guard.pageNotFound")}>
          <ProductionStatePanel
            detail={messageTranslate("shell.guard.destinationUnavailableDetail")}
            state="inaccessible"
            title={messageTranslate("shell.guard.destinationUnavailable")}
          />
        </ProductionFocusShell>
      }
    >
      {(screen) => (
        <Switch>
          <Match when={state.guardState().status === "loading"}>
            <ProductionFocusShell title={messageTranslate(screen().title)}>
              <ProductionStatePanel state="loading" />
            </ProductionFocusShell>
          </Match>
          <Match when={state.guardState().status === "anonymous"}>
            <ProductionFocusShell title={messageTranslate(screen().title)}>
              <ProductionStatePanel
                detail={messageTranslate("shell.guard.signInRequiredDetail")}
                state="inaccessible"
                title={messageTranslate("shell.guard.signInRequired")}
              />
              <a class="mx-auto mt-4 block w-fit text-accent underline" href={state.signInUrl()}>
                {messageTranslate("common.signIn")}
              </a>
            </ProductionFocusShell>
          </Match>
          <Match when={state.guardState().status === "missing-context"}>
            <ProductionFocusShell title={messageTranslate(screen().title)}>
              <ProductionStatePanel
                detail={messageTranslate("shell.guard.contextRequiredDetail")}
                state="inaccessible"
                title={messageTranslate("shell.guard.contextRequired")}
              />
            </ProductionFocusShell>
          </Match>
          <Match when={state.guardState().status === "insufficient-permission"}>
            <ProductionFocusShell title={messageTranslate(screen().title)}>
              <ProductionStatePanel state="inaccessible" title={messageTranslate("shell.guard.accessUnavailable")} />
            </ProductionFocusShell>
          </Match>
          <Match when={state.guardState().status === "authenticated"}>
            <Errored
              fallback={(error) => {
                productionErrorBoundaryLog(error(), "productionAuthenticatedRoute")
                return (
                  <ProductionFocusShell title={messageTranslate(screen().title)}>
                    <ProductionStatePanel state="error" />
                  </ProductionFocusShell>
                )
              }}
            >
              <Show
                when={state.shellKind() !== "focus" && screen().key !== "sign-in"}
                fallback={
                  <ProductionFocusShell title={messageTranslate(screen().title)}>
                    <ProductionRouteContent state={state} />
                  </ProductionFocusShell>
                }
              >
                <ProductionAuthenticatedShell
                  kind={state.shellKind() as "account" | "admin" | "invitations"}
                  title={screen().title}
                >
                  <div class="grid min-w-0 gap-4 [&>*]:min-w-0">
                    <Show when={state.pageHeaderVisible()}>
                      <AuthenticatedPageHeader title={messageTranslate(screen().title)} />
                    </Show>
                    <ProductionRouteContent state={state} />
                  </div>
                </ProductionAuthenticatedShell>
              </Show>
            </Errored>
          </Match>
        </Switch>
      )}
    </Show>
  )
}

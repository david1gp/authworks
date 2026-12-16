import { Show } from "solid-js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountAccessDemoAdapter } from "./AccountAccessDemoAdapter.js"
import { AccountWorkspaceDemoAdapter } from "./AccountWorkspaceDemoAdapter.js"
import { AccountWorkspaceToolbar } from "./AccountWorkspaceToolbar.js"
import type { accountDemoAppStateCreate } from "./accountDemoAppStateCreate.js"

/**
 * Stateless demo frame for the account workspace and the invitation screens. The workspace brings its
 * own page header; the invitation screens get the same compact header above their content.
 */
export function AccountDemoScreen(props: { state: ReturnType<typeof accountDemoAppStateCreate> }) {
  return (
    <div class="authenticated-canvas min-h-dvh bg-background text-foreground">
      <main class="authenticated-shell-main mx-auto w-full max-w-[1760px] px-4 py-4 md:px-6 md:py-6">
        <Show when={props.state.accessScreen()} fallback={<AccountWorkspaceDemoAdapter />}>
          {(screen) => (
            <div class="-mt-4 grid min-w-0 gap-4 md:-mt-6 [&>*]:min-w-0">
              <AuthenticatedPageHeader
                actions={<AccountWorkspaceToolbar administrationHref="/demo/admin" />}
                title={
                  screen() === "invitation"
                    ? messageTranslate("demo.account.scenario.invitation.title")
                    : messageTranslate("shell.nav.invitations")
                }
              />
              <AccountAccessDemoAdapter screen={screen()} />
            </div>
          )}
        </Show>
      </main>
    </div>
  )
}

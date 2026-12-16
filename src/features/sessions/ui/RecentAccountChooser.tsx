import { For, Show } from "solid-js"
import { Button } from "#ui/interactive/button/Button.jsx"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { loginRecentAccountInitialsGet } from "../../login/model/loginRecentAccountInitialsGet.js"
import type { LoginRecentAccount } from "../../login/model/loginRecentAccountSchema.js"
import { LoginBackLink } from "../../login/ui/LoginBackLink.js"
import { loginLinkButtonClass } from "../../login/ui/loginLinkButtonClass.js"
import { LoginPanelHeader } from "../../login/ui/LoginPanelHeader.js"

type RecentAccountChooserProps = {
  readonly accounts: readonly LoginRecentAccount[]
  readonly embedded?: boolean
  readonly onBack?: () => void
  readonly onSelect: (account: LoginRecentAccount) => void
  readonly onUseAnotherAccount?: () => void
  readonly pending?: boolean
}

export function RecentAccountChooser(props: RecentAccountChooserProps) {
  return (
    <section class={props.embedded ? "mb-5" : undefined}>
      <Show when={!props.embedded}>
        <LoginPanelHeader
          description={messageTranslate("login.recent.description")}
          headingId="login-recent-title"
          headingTabIndex={-1}
          title={messageTranslate("login.recent.title")}
        />
      </Show>
      <Show when={props.embedded}>
        <p class="m-0 mb-2 text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          {messageTranslate("login.recent.heading")}
        </p>
      </Show>
      <ul
        class={[
          "m-0 mb-3 grid list-none p-0",
          { "gap-2": !props.embedded, "login-recent-list": props.embedded, "mt-4": !props.embedded },
        ]}
      >
        <For each={props.accounts}>
          {(account) => (
            <li class="min-w-0">
              <Button
                class="w-full min-h-14 min-w-0 justify-start gap-3 rounded-control border-line px-3 py-2 text-left hover:bg-surface-hover"
                disabled={props.pending}
                onClick={() => props.onSelect(account)}
                type="button"
                variant="outline"
              >
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">
                  {loginRecentAccountInitialsGet(account)}
                </span>
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    class="overflow-hidden text-ellipsis whitespace-nowrap text-sm font-semibold"
                    title={account.label ?? account.identifier}
                  >
                    {account.label ?? account.identifier}
                  </span>
                </span>
              </Button>
            </li>
          )}
        </For>
      </ul>
      <Show when={!props.embedded && props.accounts.length === 0}>
        <p class="mt-4 text-sm text-muted-foreground" role="status">
          {messageTranslate("account.sessions.empty")}
        </p>
      </Show>
      <Show when={props.embedded && props.onUseAnotherAccount}>
        <div>
          <Button
            class={loginLinkButtonClass}
            disabled={props.pending}
            onClick={props.onUseAnotherAccount}
            type="button"
            variant="link"
          >
            {messageTranslate("login.recent.useAnother")}
          </Button>
        </div>
      </Show>
      <Show when={!props.embedded}>
        <Button
          class={`mt-2 ${loginLinkButtonClass}`}
          disabled={props.pending}
          onClick={props.onUseAnotherAccount}
          type="button"
          variant="link"
        >
          {messageTranslate("login.recent.other")}
        </Button>
        <Show when={props.onBack}>{(onBack) => <LoginBackLink disabled={props.pending} onBack={onBack()} />}</Show>
      </Show>
    </section>
  )
}

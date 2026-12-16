import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { mdiKeyChain } from "@adaptive-ds/mdi/mdiKeyChain.js"
import { mdiKeyRemove } from "@adaptive-ds/mdi/mdiKeyRemove.js"
import { For, Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountAreaButton } from "./AccountAreaButton.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"
import { accountRefreshTokenStatusLabelGet } from "./accountRefreshTokenStatusLabelGet.js"
import { accountRefreshTokensSectionStateCreate } from "./accountRefreshTokensSectionStateCreate.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

/** Applications with refresh-token access as dense rows; revoke one or all through icon buttons + confirmation. */
export function AccountRefreshTokensSection(props: { readonly state: AccountSecurityViewState }) {
  const state = accountRefreshTokensSectionStateCreate(
    () => props.state.refreshTokens(),
    () => props.state.refreshTokensNextPageToken(),
  )
  return (
    <AccountPanel
      actions={
        <Show when={state.canRevokeAll()}>
          <AccountAreaButton
            disabled={props.state.pendingId() !== undefined}
            icon={mdiKeyRemove}
            label={messageTranslate("account.refreshTokens.revokeAll")}
            onClick={() => void props.state.refreshTokensRevokeAll()}
            tone="danger"
          />
        </Show>
      }
      description={messageTranslate("account.refreshTokens.description")}
      facts={state.summaryFacts()}
      icon={mdiKeyChain}
      manageLabel={messageTranslate("account.tile.manage")}
      title={messageTranslate("shell.nav.applications")}
    >
      <Show
        when={props.state.refreshTokens().length > 0}
        fallback={
          <p class="m-0 px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.refreshTokens.empty")}</p>
        }
      >
        <ul
          aria-label={messageTranslate("account.refreshTokens.title")}
          class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
        >
          <For each={props.state.refreshTokens()}>
            {(token) => (
              <AccountRow
                actions={
                  <Show when={token.status === "active"}>
                    <AuthenticatedIconButton
                      disabled={props.state.pendingId() !== undefined}
                      icon={mdiKeyRemove}
                      label={messageTranslate("account.refreshTokens.revoke")}
                      onClick={() => void props.state.refreshTokenRevoke(token.familyId)}
                      tone="danger"
                    />
                  </Show>
                }
                badges={
                  <AuthenticatedStatus
                    label={messageTranslate(accountRefreshTokenStatusLabelGet(token.status).key)}
                    tone={accountRefreshTokenStatusLabelGet(token.status).tone}
                  />
                }
                icon={mdiKeyChain}
                subtitle={
                  <span class="tabular-nums">
                    {messageTranslate("account.refreshTokens.scopeCount", { count: token.scope.length })}
                    {" · "}
                    {messageTranslate("account.refreshTokens.lastUsed", {
                      date:
                        token.lastUsedAt === null
                          ? messageTranslate("account.refreshTokens.neverUsed")
                          : localeDateFormat(token.lastUsedAt, { dateStyle: "medium", timeStyle: "short" }),
                    })}
                  </span>
                }
                title={token.clientName}
              />
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.state.refreshTokensNextPageToken()}>
        <div class="border-t border-border-subtle px-3 py-2">
          <AuthenticatedButton
            disabled={props.state.pendingId() !== undefined}
            icon={mdiChevronDown}
            onClick={props.state.refreshTokensLoadMore}
            variant="outline"
          >
            {messageTranslate("account.refreshTokens.loadMore")}
          </AuthenticatedButton>
        </div>
      </Show>
    </AccountPanel>
  )
}

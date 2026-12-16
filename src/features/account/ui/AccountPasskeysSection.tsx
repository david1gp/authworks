import { mdiFingerprint } from "@adaptive-ds/mdi/mdiFingerprint.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { mdiTrashCanOutline } from "@adaptive-ds/mdi/mdiTrashCanOutline.js"
import { For, Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountAreaButton } from "./AccountAreaButton.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRoleList } from "./AccountRoleList.js"
import { AccountRow } from "./AccountRow.js"
import { accountPasskeysSectionStateCreate } from "./accountPasskeysSectionStateCreate.js"
import { accountSecuritySectionIds } from "./accountSecuritySectionIds.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

export function AccountPasskeysSection(props: { readonly state: AccountSecurityViewState }) {
  const state = accountPasskeysSectionStateCreate(() => props.state.passkeys())
  const passkeyAdd = async () => {
    await props.state.passkeyAdd()
    if (props.state.error() === undefined) state.addDialogOpenChange(false)
  }
  return (
    <AccountPanel
      actions={
        <AccountAreaButton
          icon={mdiPlus}
          label={messageTranslate("account.passkeys.add")}
          onClick={() => state.addDialogOpenChange(true)}
        />
      }
      description={messageTranslate("account.passkeys.description")}
      facts={state.summaryFacts()}
      icon={mdiFingerprint}
      id={accountSecuritySectionIds.passkeys}
      manageLabel={messageTranslate("account.tile.manage")}
      status={state.summaryStatus()}
      statusTone={state.summaryTone()}
      title={messageTranslate("shell.nav.passkeys")}
    >
      <ul
        aria-label={messageTranslate("shell.nav.passkeys")}
        class="m-0 mt-1 list-none divide-y divide-border-subtle p-0"
      >
        <Show when={state.count() === 0}>
          <li class="px-3 py-3 text-sm text-muted-foreground">{messageTranslate("account.passkeys.empty")}</li>
        </Show>
        <For each={props.state.passkeys()}>
          {(credential) => (
            <AccountRow
              actions={
                <AuthenticatedIconButton
                  disabled={props.state.pendingId() !== undefined}
                  icon={mdiTrashCanOutline}
                  label={messageTranslate("account.passkeys.remove")}
                  onClick={() => props.state.passkeyRevoke(credential.id)}
                  tone="danger"
                />
              }
              badges={<AccountRoleList values={credential.transports} />}
              icon={mdiFingerprint}
              subtitle={messageTranslate("account.passkeys.created", {
                date: localeDateFormat(credential.createdAt, { dateStyle: "medium" }),
              })}
              title={messageTranslate(credential.backedUp ? "account.passkeys.synced" : "account.passkeys.deviceBound")}
            />
          )}
        </For>
      </ul>
      <Show when={!state.addDialogOpen() ? props.state.error() : undefined}>
        {(error) => <AuthenticatedNotice class="m-3" message={error()} tone="danger" />}
      </Show>
      <AuthenticatedDialog
        description={messageTranslate("account.passkeys.description")}
        onOpenChange={state.addDialogOpenChange}
        open={state.addDialogOpen()}
        title={messageTranslate("account.passkeys.add")}
      >
        <div class="grid gap-3">
          <AuthenticatedButton
            disabled={props.state.pendingId() !== undefined}
            icon={mdiFingerprint}
            onClick={() => void passkeyAdd()}
            type="button"
          >
            {messageTranslate("account.passkeys.add")}
          </AuthenticatedButton>
          <Show when={props.state.error()}>{(error) => <AuthenticatedNotice message={error()} tone="danger" />}</Show>
        </div>
      </AuthenticatedDialog>
    </AccountPanel>
  )
}

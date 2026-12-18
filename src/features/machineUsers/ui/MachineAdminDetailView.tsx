import { mdiAutorenew } from "@adaptive-ds/mdi/mdiAutorenew.js"
import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiKeyPlus } from "@adaptive-ds/mdi/mdiKeyPlus.js"
import { mdiPencilOutline } from "@adaptive-ds/mdi/mdiPencilOutline.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedConfirmDialog } from "../../../ui/authenticated/AuthenticatedConfirmDialog.js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { MachineAdminCredentialForm } from "./MachineAdminCredentialForm.js"
import { MachineAdminCredentialTable } from "./MachineAdminCredentialTable.js"
import { MachineAdminNotice } from "./MachineAdminNotice.js"
import { MachineAdminScopeList } from "./MachineAdminScopeList.js"
import { MachineAdminSecretPanel } from "./MachineAdminSecretPanel.js"
import { MachineAdminStateBoundary } from "./MachineAdminStateBoundary.js"
import type { machineAdminDetailViewStateCreate } from "./machineAdminDetailViewStateCreate.js"
import { machineUserStatusTone } from "./machineUserStatusTone.js"

/** Machine user detail: header with icon actions, a facts grid, the client secret strip, and the credential table. */
export function MachineAdminDetailView(props: {
  readonly state: ReturnType<typeof machineAdminDetailViewStateCreate>
}) {
  const state = props.state
  return (
    <section aria-label={messageTranslate("admin.machine.users.detailTitle")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <MachineAdminStateBoundary
        emptyDetail={messageTranslate("admin.machine.users.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <Show when={state.page.machineUser()}>
          {(machineUser) => (
            <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
              <AuthenticatedPageHeader
                actions={
                  <>
                    <AuthenticatedIconButton
                      icon={mdiPencilOutline}
                      label={messageTranslate("admin.machine.users.edit")}
                      onClick={() => {
                        state.editForm.load()
                        state.editOpenSet(true)
                      }}
                    />
                    <Show when={machineUser().status === "active"}>
                      <AuthenticatedIconButton
                        disabled={state.page.pendingId() !== undefined}
                        icon={mdiCancel}
                        label={messageTranslate("admin.machine.lifecycle.deactivate")}
                        onClick={() => state.deactivateOpenSet(true)}
                      />
                    </Show>
                    <Show when={machineUser().status === "inactive"}>
                      <AuthenticatedIconButton
                        disabled={state.page.pendingId() !== undefined}
                        icon={mdiCheckCircle}
                        label={messageTranslate("admin.machine.lifecycle.activate")}
                        onClick={() => void state.page.machineUserLifecycleSet(machineUser().id, "active")}
                      />
                    </Show>
                    <AuthenticatedIconButton
                      disabled={state.page.pendingId() !== undefined}
                      icon={mdiDeleteOutline}
                      label={messageTranslate("admin.machine.lifecycle.remove")}
                      onClick={() => void state.machineUserRemove(machineUser().id)}
                      tone="danger"
                    />
                  </>
                }
                meta={
                  <AuthenticatedStatus
                    label={messageTranslate(`admin.machine.statusValue.${machineUser().status}`)}
                    tone={machineUserStatusTone(machineUser().status)}
                  />
                }
                title={machineUser().displayName}
              />

              <MachineAdminNotice notice={state.page.notice()} refusal={state.page.actionErrorGet()} />
              <Show when={state.page.issuedSecret()}>
                {(issued) => (
                  <MachineAdminSecretPanel issued={issued()} onAcknowledge={state.page.issuedSecretAcknowledge} />
                )}
              </Show>

              <AuthenticatedFieldList
                fields={[
                  {
                    identifier: true,
                    label: messageTranslate("admin.machine.users.userName"),
                    value: machineUser().userName,
                  },
                  {
                    label: messageTranslate("admin.machine.users.identifier"),
                    value: (
                      <AuthenticatedCopyReveal>
                        <AuthenticatedCopyableId
                          label={messageTranslate("admin.redesign.machineUserId")}
                          value={machineUser().id}
                        />
                      </AuthenticatedCopyReveal>
                    ),
                  },
                  {
                    label: messageTranslate("admin.machine.created"),
                    value: <AuthenticatedRelativeTime value={machineUser().createdAt} />,
                  },
                  {
                    label: messageTranslate("admin.machine.updated"),
                    value: <AuthenticatedRelativeTime value={machineUser().updatedAt} />,
                  },
                  {
                    label: messageTranslate("admin.machine.users.scopes"),
                    value: (
                      <MachineAdminScopeList
                        empty={messageTranslate("admin.machine.users.noScopes")}
                        scopes={machineUser().scopes}
                      />
                    ),
                    wide: true,
                  },
                ]}
              />

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel border border-border-subtle px-3 py-1.5 text-sm">
                <h2 class="m-0 text-sm font-medium">{messageTranslate("admin.machine.secret.title")}</h2>
                <span class="text-muted-foreground" data-secret-redacted>
                  {messageTranslate("admin.machine.secret.redacted")}
                </span>
                <span class="ms-auto">
                  <AuthenticatedIconButton
                    disabled={state.page.pendingId() !== undefined}
                    icon={mdiAutorenew}
                    label={messageTranslate("admin.machine.secret.rotate")}
                    onClick={() => void state.page.clientSecretRotate(machineUser().id)}
                  />
                </span>
              </div>

              <AuthenticatedSection
                actions={
                  <AuthenticatedDialog
                    description={messageTranslate("admin.machine.credentials.issueDescription")}
                    onOpenChange={state.issueOpenSet}
                    open={state.issueOpen()}
                    title={messageTranslate("admin.machine.credentials.issue")}
                    triggerIcon={mdiKeyPlus}
                    triggerLabel={messageTranslate("admin.machine.credentials.issue")}
                    variant="filledBlue"
                  >
                    <MachineAdminCredentialForm kindSet={state.issueKindSet} state={state.credentialForm} />
                  </AuthenticatedDialog>
                }
                description={messageTranslate("admin.machine.credentials.description")}
                title={messageTranslate("admin.machine.credentials.title")}
              >
                <MachineAdminCredentialTable state={state.page} />
              </AuthenticatedSection>

              <MachineAdminEditDialog state={state} />
              <AuthenticatedConfirmDialog
                confirmLabel={messageTranslate("admin.machine.lifecycle.deactivate")}
                description={messageTranslate("admin.common.deactivateConfirmDescription")}
                destructive
                onConfirm={() => void state.deactivateConfirm(machineUser().id)}
                onOpenChange={state.deactivateOpenSet}
                open={state.deactivateOpen()}
                title={messageTranslate("admin.common.deactivateConfirmTitle", { name: machineUser().displayName })}
              />
            </div>
          )}
        </Show>
      </MachineAdminStateBoundary>
    </section>
  )
}

function MachineAdminEditDialog(props: { readonly state: ReturnType<typeof machineAdminDetailViewStateCreate> }) {
  const state = props.state
  return (
    <AuthenticatedDialog
      onOpenChange={state.editOpenSet}
      open={state.editOpen()}
      title={messageTranslate("admin.machine.users.editTitle")}
    >
      <form
        class="grid max-w-3xl gap-4 [&_label]:text-sm [&_label]:font-medium [&_div.grid]:gap-y-1.5"
        onSubmit={state.editForm.submit}
      >
        <div class="grid min-w-0 gap-1">
          <Label for="machine-user-edit-name">{messageTranslate("admin.machine.users.displayName")}</Label>
          <AuthenticatedInput
            id="machine-user-edit-name"
            onInput={(event) => state.editForm.displayName.set(event.currentTarget.value)}
            value={state.editForm.displayName.get()}
          />
        </div>
        <div class="grid min-w-0 gap-1">
          <Label for="machine-user-edit-scopes">{messageTranslate("admin.machine.users.scopes")}</Label>
          <AuthenticatedInput
            class="font-mono text-xs"
            id="machine-user-edit-scopes"
            onInput={(event) => state.editForm.scopes.set(event.currentTarget.value)}
            value={state.editForm.scopes.get()}
          />
          <p class="text-xs leading-4 text-muted-foreground">{messageTranslate("admin.machine.users.scopesHint")}</p>
        </div>

        <Show when={state.editForm.formError()}>
          {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
        </Show>

        <div class="flex justify-end gap-2">
          <AuthenticatedButton
            disabled={state.page.pendingId() !== undefined}
            icon={mdiContentSave}
            type="submit"
            variant="filledBlue"
          >
            {messageTranslate("common.save")}
          </AuthenticatedButton>
        </div>
      </form>
    </AuthenticatedDialog>
  )
}

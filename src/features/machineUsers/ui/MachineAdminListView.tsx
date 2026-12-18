import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSearchField } from "../../../ui/authenticated/AuthenticatedSearchField.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { MachineUser } from "../public/machineUserSchema.js"
import { MachineAdminNotice } from "./MachineAdminNotice.js"
import { MachineAdminRefusalNotice } from "./MachineAdminRefusalNotice.js"
import { MachineAdminScopeList } from "./MachineAdminScopeList.js"
import { MachineAdminSecretPanel } from "./MachineAdminSecretPanel.js"
import { MachineAdminStateBoundary } from "./MachineAdminStateBoundary.js"
import type { machineAdminListViewStateCreate } from "./machineAdminListViewStateCreate.js"
import { machineUserStatusTone } from "./machineUserStatusTone.js"

/** Machine user directory: header with create dialog, one search toolbar, and a dense whole-row-link table. */
export function MachineAdminListView(props: { readonly state: ReturnType<typeof machineAdminListViewStateCreate> }) {
  const state = props.state
  const columns: AuthenticatedDataTableColumn<MachineUser>[] = [
    {
      cell: (machineUser) => (
        <span class="grid min-w-0">
          <span class="truncate font-medium">{machineUser.displayName}</span>
          {/* The user name doubles as the client ID, so the exact value stays inspectable. */}
          <span class="truncate font-mono text-xs text-muted-foreground" title={machineUser.userName}>
            {machineUser.userName}
          </span>
        </span>
      ),
      get header() {
        return messageTranslate("admin.machine.users.displayName")
      },
      key: "name",
    },
    {
      cell: (machineUser) => (
        <MachineAdminScopeList empty={messageTranslate("admin.machine.users.noScopes")} scopes={machineUser.scopes} />
      ),
      class: "max-w-[24rem]",
      get header() {
        return messageTranslate("admin.machine.users.scopes")
      },
      key: "scopes",
    },
    {
      cell: (machineUser) => (
        <AuthenticatedStatus
          label={messageTranslate(`admin.machine.statusValue.${machineUser.status}`)}
          tone={machineUserStatusTone(machineUser.status)}
        />
      ),
      get header() {
        return messageTranslate("admin.machine.status")
      },
      key: "status",
    },
    {
      align: "end",
      cell: (machineUser) => <AuthenticatedRelativeTime value={machineUser.updatedAt} />,
      class: "whitespace-nowrap tabular-nums",
      get header() {
        return messageTranslate("admin.machine.updated")
      },
      key: "updated",
    },
  ]

  return (
    <section aria-label={messageTranslate("admin.machine.users.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        actions={
          <AuthenticatedDialog
            description={messageTranslate("admin.machine.users.createDescription")}
            onOpenChange={state.createOpenSet}
            open={state.createOpen()}
            title={messageTranslate("admin.machine.users.create")}
            triggerIcon={mdiPlus}
            triggerLabel={messageTranslate("admin.machine.users.create")}
            variant="filledBlue"
          >
            <form
              class="grid max-w-3xl gap-4 [&_label]:text-sm [&_label]:font-medium [&_div.grid]:gap-y-1.5"
              onSubmit={state.createSubmit}
            >
              <div class="grid items-start gap-3 sm:grid-cols-2">
                <div class="grid min-w-0 gap-1">
                  <Label for="machine-user-display-name">{messageTranslate("admin.machine.users.displayName")}</Label>
                  <AuthenticatedInput
                    id="machine-user-display-name"
                    onInput={(event) => state.displayName.set(event.currentTarget.value)}
                    value={state.displayName.get()}
                  />
                </div>
                <div class="grid min-w-0 gap-1">
                  <Label for="machine-user-user-name">{messageTranslate("admin.machine.users.userName")}</Label>
                  <AuthenticatedInput
                    class="font-mono text-xs"
                    id="machine-user-user-name"
                    onInput={(event) => state.userName.set(event.currentTarget.value)}
                    value={state.userName.get()}
                  />
                  <p class="text-xs leading-4 text-muted-foreground">
                    {messageTranslate("admin.machine.users.userNameHint")}
                  </p>
                </div>
              </div>

              <div class="grid min-w-0 gap-1">
                <Label for="machine-user-scopes">{messageTranslate("admin.machine.users.scopes")}</Label>
                <AuthenticatedInput
                  class="font-mono text-xs"
                  id="machine-user-scopes"
                  onInput={(event) => state.scopes.set(event.currentTarget.value)}
                  value={state.scopes.get()}
                />
                <p class="text-xs leading-4 text-muted-foreground">
                  {messageTranslate("admin.machine.users.scopesHint")}
                </p>
              </div>

              <Show when={state.page.dialogErrorGet()}>
                {(detail) => <MachineAdminRefusalNotice detail={detail()} />}
              </Show>
              <Show when={state.formError()}>
                {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
              </Show>

              {/* Creation issues client credentials once, so the warning precedes the action. */}
              <p class="rounded-control border border-warning/35 bg-warning-soft px-3.5 py-3 text-xs leading-5 text-warning">
                {messageTranslate("admin.machine.users.createSecretHint")}
              </p>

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
        }
        description={messageTranslate("admin.machine.users.description")}
        title={messageTranslate("admin.machine.users.title")}
      />
      <AuthenticatedPageToolbar label={messageTranslate("admin.machine.users.title")}>
        <AuthenticatedSearchField
          class="w-full sm:w-72"
          label={messageTranslate("admin.machine.users.search")}
          onInput={state.searchSet}
          placeholder={messageTranslate("admin.machine.users.search")}
          value={state.search()}
        />
      </AuthenticatedPageToolbar>

      <MachineAdminNotice notice={state.page.notice()} refusal={state.page.actionErrorGet()} />
      <Show when={state.page.issuedSecret()}>
        {(issued) => <MachineAdminSecretPanel issued={issued()} onAcknowledge={state.page.issuedSecretAcknowledge} />}
      </Show>

      <MachineAdminStateBoundary
        emptyDetail={messageTranslate("admin.machine.users.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <AuthenticatedSection>
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.machine.users.title")}
            columns={columns}
            empty={() => (
              <AuthenticatedEmptyState
                description={messageTranslate("admin.machine.users.empty")}
                title={messageTranslate("admin.machine.users.title")}
              />
            )}
            rowHref={(machineUser) => state.machineUserHref(machineUser.id)}
            rowKey={(machineUser) => machineUser.id}
            rows={state.filteredMachineUsers()}
          />
          <AuthenticatedPagination
            nextAvailable={state.page.hasNextPage()}
            onNext={state.page.pageNext}
            onPrevious={state.page.pagePrevious}
            previousAvailable={state.page.hasPreviousPage()}
          />
        </AuthenticatedSection>
      </MachineAdminStateBoundary>
    </section>
  )
}

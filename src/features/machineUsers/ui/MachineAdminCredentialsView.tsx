import { mdiKeyPlus } from "@adaptive-ds/mdi/mdiKeyPlus.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { MachineAdminCredentialForm } from "./MachineAdminCredentialForm.js"
import { MachineAdminCredentialTable } from "./MachineAdminCredentialTable.js"
import { MachineAdminNotice } from "./MachineAdminNotice.js"
import { MachineAdminSecretPanel } from "./MachineAdminSecretPanel.js"
import { MachineAdminStateBoundary } from "./MachineAdminStateBoundary.js"
import type { machineAdminCredentialsViewStateCreate } from "./machineAdminCredentialsViewStateCreate.js"

/** The realm-wide credential overview, scoped to one machine user at a time. */
export function MachineAdminCredentialsView(props: {
  readonly state: ReturnType<typeof machineAdminCredentialsViewStateCreate>
}) {
  const state = props.state
  return (
    <section aria-label={messageTranslate("admin.machine.credentials.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        title={messageTranslate("admin.machine.credentials.title")}
        meta={
          <span class="tabular-nums">
            {messageTranslate("admin.machine.credentials.count", { count: state.page.credentials().length })}
          </span>
        }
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
      />
      <AuthenticatedPageToolbar label={messageTranslate("admin.machine.credentials.title")}>
        <Label class="sr-only" for="machine-credential-subject">
          {messageTranslate("admin.machine.credentials.subject")}
        </Label>
        <div class="w-full sm:w-72">
          <AuthenticatedSelect
            getOptions={() => state.page.machineUsers().map((machineUser) => machineUser.id)}
            id="machine-credential-subject"
            valueSignal={state.machineUserIdSignal}
            valueText={(machineUserId) => state.page.machineUserName(machineUserId)}
          />
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:ms-auto">
          <Show when={state.activeMachineUserId() !== ""}>
            <a class="font-medium text-accent hover:underline" href={state.machineUserDetailHref()}>
              {state.page.machineUserName(state.activeMachineUserId())}
            </a>
          </Show>
          <a class="font-medium text-accent hover:underline" href={state.serviceAccountsHref()}>
            {messageTranslate("admin.users.directoryTabServiceAccounts")}
          </a>
        </div>
      </AuthenticatedPageToolbar>

      <MachineAdminNotice notice={state.page.notice()} refusal={state.page.actionErrorGet()} />
      <Show when={state.page.issuedSecret()}>
        {(issued) => <MachineAdminSecretPanel issued={issued()} onAcknowledge={state.page.issuedSecretAcknowledge} />}
      </Show>

      <MachineAdminStateBoundary
        emptyDetail={messageTranslate("admin.machine.credentials.empty")}
        error={state.page.error()}
        onRetry={state.page.reload}
        status={state.page.status()}
        reloading={state.page.reloading()}
      >
        <AuthenticatedSection>
          <MachineAdminCredentialTable state={state.page} />
        </AuthenticatedSection>
      </MachineAdminStateBoundary>
    </section>
  )
}

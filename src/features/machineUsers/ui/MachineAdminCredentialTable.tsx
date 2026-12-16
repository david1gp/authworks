import { mdiKeyRemove } from "@adaptive-ds/mdi/mdiKeyRemove.js"
import { Show } from "solid-js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { MachineCredential } from "../public/machineCredentialSchema.js"
import { MachineAdminScopeList } from "./MachineAdminScopeList.js"
import type { MachineAdminPageState } from "./machineAdminPageStateCreate.js"
import { machineCredentialStateTone } from "./machineCredentialStateTone.js"

const kindKeys = {
  access_token: "admin.machine.credentials.kindAccessToken",
  api_key: "admin.machine.credentials.kindApiKey",
  client_secret: "admin.machine.credentials.kindClientSecret",
  personal_access_token: "admin.machine.credentials.kindToken",
} as const

const stateKeys = {
  active: "admin.machine.credentials.stateActive",
  expired: "admin.machine.credentials.stateExpired",
  revoked: "admin.machine.credentials.stateRevoked",
} as const

/**
 * Dense credential table (metadata only; a stored secret value is never rendered here). The revoke action is an
 * icon button at the row end that opens the shared confirmation.
 */
export function MachineAdminCredentialTable(props: { readonly state: MachineAdminPageState }) {
  const state = props.state
  const credentialName = (credential: MachineCredential) =>
    credential.name ?? messageTranslate("admin.machine.credentials.unnamed")
  const columns: AuthenticatedDataTableColumn<MachineCredential>[] = [
    {
      cell: (credential) => <span class="font-medium">{credentialName(credential)}</span>,
      get header() {
        return messageTranslate("admin.machine.credentials.name")
      },
      key: "name",
    },
    {
      cell: (credential) => <span class="whitespace-nowrap">{messageTranslate(kindKeys[credential.kind])}</span>,
      get header() {
        return messageTranslate("admin.machine.credentials.kind")
      },
      key: "kind",
    },
    {
      // Scopes are matched exactly, so they wrap in full rather than truncating.
      cell: (credential) => <MachineAdminScopeList scopes={credential.scopes} />,
      class: "max-w-[20rem]",
      get header() {
        return messageTranslate("admin.machine.credentials.scopes")
      },
      key: "scopes",
    },
    {
      cell: (credential) => <AuthenticatedRelativeTime value={credential.createdAt} />,
      class: "whitespace-nowrap tabular-nums",
      get header() {
        return messageTranslate("admin.machine.created")
      },
      key: "created",
    },
    {
      cell: (credential) =>
        credential.expiresAt === undefined ? (
          messageTranslate("admin.machine.credentials.neverExpires")
        ) : (
          <AuthenticatedRelativeTime value={credential.expiresAt} />
        ),
      class: "whitespace-nowrap tabular-nums",
      get header() {
        return messageTranslate("admin.machine.credentials.expires")
      },
      key: "expires",
    },
    {
      cell: (credential) => (
        <AuthenticatedStatus
          label={messageTranslate(stateKeys[state.credentialState(credential)])}
          tone={machineCredentialStateTone(state.credentialState(credential))}
        />
      ),
      get header() {
        return messageTranslate("admin.machine.status")
      },
      key: "status",
    },
    {
      align: "end",
      // A revoked credential offers no further action; revocation is final.
      cell: (credential) => (
        <Show when={state.credentialState(credential) !== "revoked"}>
          <AuthenticatedIconButton
            disabled={state.pendingId() !== undefined}
            icon={mdiKeyRemove}
            label={messageTranslate("admin.machine.credentials.revoke")}
            onClick={() => void state.credentialRevoke(credential.id)}
            tone="danger"
          />
        </Show>
      ),
      class: authenticatedTableClasses.action,
      get header() {
        return messageTranslate("admin.redesign.actions")
      },
      key: "actions",
    },
  ]

  return (
    <>
      <AuthenticatedDataTable
        bare
        caption={messageTranslate("admin.machine.credentials.title")}
        columns={columns}
        empty={() => (
          <AuthenticatedEmptyState
            description={messageTranslate("admin.machine.credentials.empty")}
            title={messageTranslate("admin.machine.credentials.title")}
          />
        )}
        rowKey={(credential) => credential.id}
        rows={state.credentials()}
      />
      <AuthenticatedPagination
        nextAvailable={state.hasNextPage()}
        onNext={state.pageNext}
        onPrevious={state.pagePrevious}
        previousAvailable={state.hasPreviousPage()}
      />
    </>
  )
}

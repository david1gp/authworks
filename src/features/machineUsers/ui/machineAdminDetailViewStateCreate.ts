import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { machineAdminCredentialFormStateCreate } from "./machineAdminCredentialFormStateCreate.js"
import { machineAdminEditFormStateCreate } from "./machineAdminEditFormStateCreate.js"
import type { MachineAdminPageState } from "./machineAdminPageStateCreate.js"

/**
 * View state for a single machine user: lifecycle, the write-only client secret, and the
 * credentials it owns. No stored secret is ever read back; it can only be rotated or revoked.
 */
export function machineAdminDetailViewStateCreate(options: {
  readonly editOpen: () => boolean
  readonly editOpenSet: (open: boolean) => void
  readonly issueKind: () => "api_key" | "personal_access_token"
  readonly issueKindSet: (kind: "api_key" | "personal_access_token") => void
  readonly issueOpen: () => boolean
  readonly issueOpenSet: (open: boolean) => void
  readonly onRemoved: () => void
  readonly page: MachineAdminPageState
}) {
  const machineUserId = () => options.page.machineUser()?.id

  const credentialForm = machineAdminCredentialFormStateCreate({
    kind: options.issueKind,
    machineUserId,
    onIssued: () => options.issueOpenSet(false),
    page: options.page,
  })

  const deactivateOpen = createSignalObject(false)

  const editForm = machineAdminEditFormStateCreate({
    machineUserId,
    onSaved: () => options.editOpenSet(false),
    page: options.page,
  })

  return {
    credentialForm,
    deactivateConfirm: async (id: string) => {
      deactivateOpen.set(false)
      await options.page.machineUserLifecycleSet(id, "inactive")
    },
    deactivateOpen: deactivateOpen.get,
    deactivateOpenSet: (open: boolean) => deactivateOpen.set(open),
    editForm,
    editOpen: options.editOpen,
    editOpenSet: options.editOpenSet,
    issueKind: options.issueKind,
    issueKindSet: options.issueKindSet,
    issueOpen: options.issueOpen,
    issueOpenSet: (open: boolean) => {
      options.page.dialogErrorClear()
      options.issueOpenSet(open)
    },
    machineUserRemove: async (id: string) => {
      await options.page.machineUserLifecycleSet(id, "removed")
      if (options.page.machineUser()?.status === "removed") options.onRemoved()
    },
    page: options.page,
  }
}

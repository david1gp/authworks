import { AuthenticatedConfirmDialog } from "../../../ui/authenticated/AuthenticatedConfirmDialog.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProjectAdminDeactivateState } from "./projectAdminDeactivateStateCreate.js"

export function ProjectAdminDeactivateConfirm(props: { readonly state: ProjectAdminDeactivateState }) {
  const state = props.state
  return (
    <AuthenticatedConfirmDialog
      confirmLabel={messageTranslate("admin.projects.lifecycle.deactivate")}
      description={messageTranslate("admin.common.deactivateConfirmDescription")}
      destructive
      onConfirm={state.confirm}
      onOpenChange={(open) => {
        if (!open) state.cancel()
      }}
      open={state.open()}
      title={messageTranslate("admin.common.deactivateConfirmTitle", { name: state.name() })}
    />
  )
}

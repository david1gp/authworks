import { onCleanup } from "solid-js"
import { AuthenticatedConfirmDialog } from "../../../ui/authenticated/AuthenticatedConfirmDialog.js"
import type { ConfirmState } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

/**
 * Renders the promise-based confirmation state of an account adapter as the shared destructive confirm
 * dialog. Every revoke/remove/unlink icon button calls into a state action that awaits this dialog, so no
 * native prompt is ever used. Unmounting settles an open request as declined.
 */
export function AccountConfirmDialog(props: { readonly state: ConfirmState }) {
  onCleanup(() => props.state.dispose())
  return (
    <AuthenticatedConfirmDialog
      confirmLabel={props.state.acceptLabel() ?? messageTranslate("common.continue")}
      description={props.state.message()}
      destructive
      onConfirm={props.state.accept}
      onOpenChange={(open) => {
        if (!open) props.state.cancel()
      }}
      open={props.state.open()}
      title={props.state.title() ?? messageTranslate("account.confirmTitle")}
    />
  )
}

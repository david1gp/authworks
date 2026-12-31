import { onCleanup } from "solid-js"
import { AuthenticatedConfirmDialog } from "../../../ui/authenticated/AuthenticatedConfirmDialog.js"
import type { ConfirmState } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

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

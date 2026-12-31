import { onCleanup } from "solid-js"
import { AuthenticatedConfirmDialog } from "../authenticated/AuthenticatedConfirmDialog.js"
import type { MessageKey } from "../i18n/model/messageKeySchema.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import type { ConfirmState } from "./confirmStateCreate.js"

export function ConfirmDialog(props: { readonly state: ConfirmState; readonly titleKey: MessageKey }) {
  const state = props.state

  onCleanup(() => state.dispose())

  return (
    <AuthenticatedConfirmDialog
      confirmLabel={state.acceptLabel() ?? messageTranslate("common.continue")}
      description={state.message()}
      destructive
      onConfirm={state.accept}
      onOpenChange={(open) => !open && state.cancel()}
      open={state.open()}
      title={state.title() ?? messageTranslate(props.titleKey)}
    />
  )
}

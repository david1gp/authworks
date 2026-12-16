import { onCleanup } from "solid-js"
import { AuthenticatedConfirmDialog } from "../authenticated/AuthenticatedConfirmDialog.js"
import type { MessageKey } from "../i18n/model/messageKeySchema.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import type { ConfirmState } from "./confirmStateCreate.js"

/**
 * The localized, cancelable confirmation shown before a destructive action. It is a modal
 * alert dialog so every feature shows the same prompt in production and in the stateless
 * demo instead of a native prompt or a silent auto-accept. The title key stays feature-owned.
 * It renders through `AuthenticatedConfirmDialog`, so promise-based and controlled confirmations look identical.
 */
export function ConfirmDialog(props: { readonly state: ConfirmState; readonly titleKey: MessageKey }) {
  const state = props.state

  // Unmounting the dialog settles any open promise, so no caller waits on a gone screen.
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

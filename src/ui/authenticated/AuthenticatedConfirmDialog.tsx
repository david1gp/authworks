import Dialog from "@corvu-next/dialog"
import { type JSX } from "@solidjs/web"
import { createEffect, Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { confirmDialogStack } from "../confirm/confirmDialogStack.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { AuthenticatedButton } from "./AuthenticatedButton.js"
import { AuthenticatedNotice } from "./AuthenticatedNotice.js"
import { authenticatedDialogClasses } from "./authenticatedDialogClasses.js"

/**
 * Controlled confirmation dialog for destructive (or otherwise irreversible) actions, replacing
 * `window.confirm`. It stays open while `pending` (cancel and dismissal are blocked) and shows a failed
 * action through `errorMessage`. Pair it with `AuthenticatedIconButton tone="danger"`. For the promise-based
 * flow used by existing adapters see `ConfirmDialog`.
 */
export function AuthenticatedConfirmDialog(props: {
  readonly cancelLabel?: string
  readonly confirmLabel: string
  readonly description?: JSX.Element
  readonly destructive?: boolean
  readonly errorMessage?: string | undefined
  readonly onConfirm: () => void
  readonly onOpenChange: (open: boolean) => void
  readonly open: boolean
  readonly pending?: boolean
  readonly title: string
}) {
  // While open this is the active modal layer, so an underlying dialog suspends its focus trap. Solid 2 runs
  // the returned function when the effect re-runs or is disposed; `onCleanup` inside the effect callback has no
  // owner and would leave the stack active forever, disabling focus trap and Escape on every later dialog.
  createEffect(
    () => props.open,
    (open) => {
      if (!open) return
      return confirmDialogStack.enter()
    },
  )

  return (
    <Dialog
      onOpenChange={(open) => {
        if (props.pending && !open) return
        props.onOpenChange(open)
      }}
      open={props.open}
      role="alertdialog"
    >
      <Dialog.Portal>
        <Dialog.Overlay class={classMerge(authenticatedDialogClasses.overlay, "z-[60]")} data-confirm-backdrop />
        <Dialog.Content
          class={classMerge(authenticatedDialogClasses.content, "z-[70] w-[calc(100vw-2rem)] max-w-md")}
          data-confirm-dialog
        >
          <Dialog.Label class="m-0 mb-1 text-base font-semibold">{props.title}</Dialog.Label>
          <Show when={props.description}>
            <Dialog.Description class="m-0 mb-4 break-words text-sm text-muted-foreground">
              {props.description}
            </Dialog.Description>
          </Show>
          <Show when={props.errorMessage}>
            {(message) => <AuthenticatedNotice class="mb-3" message={message()} tone="danger" />}
          </Show>
          <div class="flex flex-wrap justify-end gap-2">
            <AuthenticatedButton
              data-confirm-cancel
              disabled={props.pending}
              onClick={() => props.onOpenChange(false)}
              variant="outline"
            >
              {props.cancelLabel ?? messageTranslate("common.cancel")}
            </AuthenticatedButton>
            <AuthenticatedButton
              aria-busy={props.pending ? "true" : "false"}
              data-confirm-accept
              isLoading={props.pending}
              onClick={props.onConfirm}
              variant={props.destructive ? "filledRed" : "filledBlue"}
            >
              {props.confirmLabel}
            </AuthenticatedButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}

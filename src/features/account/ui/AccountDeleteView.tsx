import { mdiAccountRemoveOutline } from "@adaptive-ds/mdi/mdiAccountRemoveOutline.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountStateBoundary } from "./AccountStateBoundary.js"
import { AccountTileAction } from "./AccountTileAction.js"
import { accountDeleteViewStateCreate } from "./accountDeleteViewStateCreate.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

type AccountDeleteViewProps = {
  readonly confirmation: string
  readonly dialogOpen: boolean
  readonly email: string
  readonly errorDetail?: ProductionErrorDetailValue
  readonly onConfirmationInput: (value: string) => void
  readonly onDelete: (event: SubmitEvent) => void
  readonly onDialogOpenChange: (open: boolean) => void
  readonly onRetry: () => void
  readonly pending: boolean
  readonly status: AccountViewStatus
  readonly validationMessage?: string
}

export function AccountDeleteView(props: AccountDeleteViewProps) {
  const state = accountDeleteViewStateCreate(props)
  return (
    <AccountStateBoundary
      detail={state.boundary().detail}
      errorDetail={state.boundary().errorDetail}
      onRetry={props.onRetry}
      state={state.boundary().state}
      title={state.boundary().title}
    >
      <Show
        when={props.status !== "success"}
        fallback={
          <ProductionStatePanel
            detail={messageTranslate("account.delete.deletedDetail")}
            state="empty"
            title={messageTranslate("account.delete.deletedTitle")}
          />
        }
      >
        <AccountPanel
          icon={mdiAccountRemoveOutline}
          tileAction={
            <AccountTileAction
              disabled={props.pending}
              icon={mdiAccountRemoveOutline}
              label={messageTranslate("account.tile.deleteAccount")}
              onClick={() => props.onDialogOpenChange(true)}
              title={messageTranslate("account.delete.title")}
              tone="danger"
            />
          }
          title={messageTranslate("account.delete.title")}
          tone="danger"
        >
          <AuthenticatedDialog
            description={messageTranslate("account.delete.warning")}
            onOpenChange={props.onDialogOpenChange}
            open={props.dialogOpen}
            title={messageTranslate("account.delete.title")}
          >
            <form class="grid gap-3" onSubmit={props.onDelete}>
              <div class="grid min-w-0 gap-1">
                <Label for="account-delete-confirmation">
                  {messageTranslate("account.delete.confirmLabel", { email: props.email })}
                </Label>
                <AuthenticatedInput
                  autocomplete="off"
                  disabled={props.pending}
                  id="account-delete-confirmation"
                  onInput={(event) => props.onConfirmationInput(event.currentTarget.value)}
                  required
                  value={props.confirmation}
                />
              </div>
              <Show when={props.errorDetail}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
              <Show when={props.validationMessage}>
                {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
              </Show>
              <div>
                <AuthenticatedButton
                  disabled={props.pending || !state.confirmationMatches()}
                  icon={mdiAccountRemoveOutline}
                  type="submit"
                  variant="filledRed"
                >
                  {messageTranslate("account.delete.submit")}
                </AuthenticatedButton>
              </div>
            </form>
          </AuthenticatedDialog>
        </AccountPanel>
      </Show>
    </AccountStateBoundary>
  )
}

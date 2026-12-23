import { mdiAccountCircleOutline } from "@adaptive-ds/mdi/mdiAccountCircleOutline.js"
import { mdiCloudUploadOutline } from "@adaptive-ds/mdi/mdiCloudUploadOutline.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDelete } from "@adaptive-ds/mdi/mdiDelete.js"
import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { userPictureConstraints } from "../../users/public/userPictureConstraints.js"
import type { AccountPictureViewStatus } from "./accountPictureViewStatus.js"
import { accountProfilePictureFieldStateCreate } from "./accountProfilePictureFieldStateCreate.js"

const accountPictureAcceptAttribute = userPictureConstraints.contentTypes.join(",")

export function AccountProfilePictureField(props: {
  readonly errorDetail?: ProductionErrorDetailValue
  readonly onRemove: () => void
  readonly onUpload: (file: File) => void
  readonly status: AccountPictureViewStatus
  readonly url: string
}) {
  const state = accountProfilePictureFieldStateCreate({
    onRemove: () => props.onRemove(),
    onUpload: (file) => props.onUpload(file),
    status: () => props.status,
    url: () => props.url,
  })
  return (
    <div class="relative shrink-0">
      <AuthenticatedDialog
        class="!size-14 !rounded-full !p-0 overflow-hidden"
        onOpenChange={state.openChange}
        open={state.open()}
        title={messageTranslate("account.profile.picture")}
        triggerLabel={
          <>
            <span class="sr-only">{messageTranslate("account.profile.pictureChange")}</span>
            <Show
              fallback={<Icon class="size-12 text-muted-foreground" path={mdiAccountCircleOutline} />}
              when={props.url && !state.pictureFailed()}
            >
              <img alt="" class="size-full object-cover" onError={state.onPictureError} src={props.url} />
            </Show>
          </>
        }
        variant="outline"
      >
        <input
          accept={accountPictureAcceptAttribute}
          aria-hidden="true"
          class="sr-only"
          disabled={state.busy()}
          onChange={state.onFileInputChange}
          ref={state.fileInputSet}
          tabindex={-1}
          type="file"
        />
        <div class="grid justify-items-center gap-3">
          <div class="grid size-28 place-items-center overflow-hidden rounded-full border border-line bg-muted">
            <Show
              fallback={<Icon class="size-12 text-accent" path={mdiAccountCircleOutline} />}
              when={state.hasPicture() && !state.pictureFailed()}
            >
              <img
                alt={messageTranslate("account.profile.picturePreview")}
                class="size-full object-cover"
                onError={state.onPictureError}
                src={state.previewUrl()}
              />
            </Show>
          </div>
          <div
            aria-disabled={state.busy() ? "true" : "false"}
            aria-label={messageTranslate("account.profile.pictureChoose")}
            class={`grid w-full cursor-pointer justify-items-center gap-2 rounded-panel border-2 border-dashed p-5 text-center focus-visible:ring-2 focus-visible:ring-primary ${state.isDragging() ? "border-primary bg-primary/5" : "border-line"}`}
            onClick={state.openFilePicker}
            onDragEnter={state.onDragEnter}
            onDragLeave={state.onDragLeave}
            onDragOver={state.onDragOver}
            onDrop={state.onDrop}
            onKeyDown={state.onKeyDown}
            // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- the drag target also opens the native file picker
            role="button"
            tabindex={state.busy() ? -1 : 0}
          >
            <Icon class="size-8 text-accent" path={mdiCloudUploadOutline} />
            <span class="text-sm">{messageTranslate("account.profile.pictureDropHint")}</span>
            <span class="rounded-panel border border-line px-3 py-1 text-sm">
              {messageTranslate("account.profile.pictureChoose")}
            </span>
          </div>
          <p class="text-xs text-muted-foreground">{messageTranslate("account.profile.pictureHint")}</p>
          <Show when={state.selectedFile()}>{(file) => <p class="break-all text-sm">{file().name}</p>}</Show>
          <Show when={state.validationMessage()}>
            {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
          </Show>
          <Show when={props.errorDetail}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
          <Show when={state.busy()}>
            <span role="status" class="text-sm text-muted-foreground">
              {messageTranslate(
                props.status === "removing" ? "account.profile.pictureRemoving" : "account.profile.pictureUploading",
              )}
            </span>
          </Show>
          <div class="flex flex-wrap justify-center gap-2">
            <AuthenticatedButton
              disabled={state.busy() || !state.selectedFile()}
              icon={mdiContentSave}
              onClick={state.save}
              type="button"
            >
              {messageTranslate("account.profile.save")}
            </AuthenticatedButton>
            <AuthenticatedButton
              disabled={state.busy()}
              onClick={() => state.openChange(false)}
              type="button"
              variant="outline"
            >
              {messageTranslate("account.profile.cancel")}
            </AuthenticatedButton>
            <Show when={props.url.length > 0}>
              <AuthenticatedButton
                class="shadow-xs"
                disabled={state.busy()}
                icon={mdiDelete}
                onClick={state.remove}
                type="button"
                variant="outlineRed"
              >
                {messageTranslate("account.profile.pictureRemove")}
              </AuthenticatedButton>
            </Show>
          </div>
        </div>
      </AuthenticatedDialog>
      <Show when={props.status === "success"}>
        <AuthenticatedNotice
          class="absolute top-full left-0 z-10 mt-1 w-max max-w-64 px-2.5 py-1.5 text-xs"
          message={messageTranslate("account.profile.pictureSaved")}
        />
      </Show>
    </div>
  )
}

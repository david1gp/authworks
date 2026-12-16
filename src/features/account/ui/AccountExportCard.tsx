import { mdiDownloadOutline } from "@adaptive-ds/mdi/mdiDownloadOutline.js"
import { Show } from "solid-js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountRow } from "./AccountRow.js"

export function AccountExportCard(props: {
  readonly exportErrorMessage?: string
  readonly exportPending: boolean
  readonly onExportDownload: () => void
}) {
  return (
    <AccountPanel
      class="h-full"
      description={messageTranslate("account.export.description")}
      icon={mdiDownloadOutline}
      title={messageTranslate("account.export.title")}
    >
      <ul class="m-0 mt-1 list-none p-0">
        <AccountRow
          actions={
            <AuthenticatedIconButton
              disabled={props.exportPending}
              icon={mdiDownloadOutline}
              label={messageTranslate("account.export.download")}
              onClick={() => void props.onExportDownload()}
            />
          }
          title={
            props.exportPending
              ? messageTranslate("account.export.downloading")
              : messageTranslate("account.export.download")
          }
        />
      </ul>
      <Show when={props.exportErrorMessage}>
        {(message) => <AuthenticatedNotice class="m-3 mt-0" message={message()} tone="danger" />}
      </Show>
    </AccountPanel>
  )
}

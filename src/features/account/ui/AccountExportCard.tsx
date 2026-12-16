import { mdiDownloadOutline } from "@adaptive-ds/mdi/mdiDownloadOutline.js"
import { Show } from "solid-js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountTileAction } from "./AccountTileAction.js"

/** Data export tile: its one action downloads the export directly. */
export function AccountExportCard(props: {
  readonly exportErrorMessage?: string
  readonly exportPending: boolean
  readonly onExportDownload: () => void
}) {
  return (
    <AccountPanel
      icon={mdiDownloadOutline}
      notice={
        <Show when={props.exportErrorMessage}>
          {(message) => <AuthenticatedNotice class="mt-1.5" message={message()} tone="danger" />}
        </Show>
      }
      tileAction={
        <AccountTileAction
          disabled={props.exportPending}
          icon={mdiDownloadOutline}
          label={messageTranslate(props.exportPending ? "account.export.downloading" : "account.export.download")}
          onClick={() => void props.onExportDownload()}
          title={messageTranslate("account.export.title")}
        />
      }
      title={messageTranslate("account.export.title")}
    />
  )
}

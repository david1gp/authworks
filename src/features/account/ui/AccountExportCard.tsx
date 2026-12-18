import { mdiDownloadOutline } from "@adaptive-ds/mdi/mdiDownloadOutline.js"
import { Show } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { AccountPanel } from "./AccountPanel.js"
import { AccountTileAction } from "./AccountTileAction.js"

/** Data export tile: its one action downloads the export directly. */
export function AccountExportCard(props: {
  readonly exportErrorDetail?: ProductionErrorDetailValue
  readonly exportPending: boolean
  readonly onExportDownload: () => void
}) {
  return (
    <AccountPanel
      icon={mdiDownloadOutline}
      notice={
        <Show when={props.exportErrorDetail}>
          {(detail) => <ProductionErrorNotice class="mt-1.5" detail={detail()} />}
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

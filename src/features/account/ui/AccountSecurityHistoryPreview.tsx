import { For } from "solid-js"
import { authenticatedIsoDateTimeGet } from "../../../ui/authenticated/authenticatedIsoDateTimeGet.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { AccountSecurityHistoryItem } from "../public/accountSecurityHistoryItemSchema.js"
import { accountSecurityHistoryMessageKeyGet } from "./accountSecurityHistoryMessageKeyGet.js"

/** The latest few security events as one compact line each, shown in the activity tile while it is collapsed. */
export function AccountSecurityHistoryPreview(props: { readonly items: readonly AccountSecurityHistoryItem[] }) {
  return (
    <ul class="m-0 grid min-w-0 list-none gap-0.5 p-0 text-sm" data-security-history-preview>
      <For each={props.items}>
        {(item) => (
          <li class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
            <span class="min-w-0 flex-1 basis-40">
              {messageTranslate(accountSecurityHistoryMessageKeyGet(item).display)}
            </span>
            <time
              class="shrink-0 text-xs tabular-nums text-muted-foreground"
              datetime={authenticatedIsoDateTimeGet(item.occurredAt)}
            >
              {localeDateFormat(item.occurredAt, { dateStyle: "medium", timeStyle: "short" })}
            </time>
          </li>
        )}
      </For>
    </ul>
  )
}

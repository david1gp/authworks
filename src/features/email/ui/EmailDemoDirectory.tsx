import { For } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { emailPreviewFixtures } from "../fixtures/emailPreviewFixtures.js"

export function EmailDemoDirectory() {
  return (
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-2">
      <For each={emailPreviewFixtures}>
        {(fixture) => (
          <li class="relative grid min-w-0 gap-0.5 rounded-control border border-border-subtle bg-background px-3 py-2 hover:border-border-strong hover:bg-hover">
            <p class="truncate font-mono text-xs text-muted-foreground">{fixture.contract}</p>
            <p class="truncate text-sm font-medium">{messageTranslate(fixture.titleKey)}</p>
            <p class="truncate text-sm text-muted-foreground">{fixture.message.subject}</p>
            <a
              class="mt-1 w-fit text-sm font-medium text-accent after:absolute after:inset-0 hover:underline"
              href={`/demo/emails/${fixture.id}`}
            >
              {messageTranslate("email.directory.open")}
            </a>
          </li>
        )}
      </For>
    </ul>
  )
}

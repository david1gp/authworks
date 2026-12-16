import { For } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { emailPreviewFixtures } from "../fixtures/emailPreviewFixtures.js"

type EmailPreviewFixture = (typeof emailPreviewFixtures)[number]

export function EmailPreviewPage(props: { fixture: EmailPreviewFixture }) {
  return (
    <div class="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label={messageTranslate("email.directory.title")} class="hidden lg:block">
        <ul class="grid gap-0.5">
          <For each={emailPreviewFixtures}>
            {(fixture) => (
              <li>
                <a
                  aria-current={fixture.id === props.fixture.id ? "page" : undefined}
                  class="block truncate rounded-control px-2 py-1.5 text-sm text-muted-foreground hover:bg-hover hover:text-foreground aria-[current=page]:bg-hover aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                  href={`/demo/emails/${fixture.id}`}
                >
                  {messageTranslate(fixture.titleKey)}
                </a>
              </li>
            )}
          </For>
        </ul>
      </nav>
      <div class="grid min-w-0 gap-3">
        <header class="flex flex-wrap items-end justify-between gap-2">
          <div class="min-w-0">
            <p class="font-mono text-xs text-muted-foreground">{props.fixture.contract}</p>
            <h1 class="text-base font-semibold lg:text-lg">{messageTranslate(props.fixture.titleKey)}</h1>
          </div>
          <a class="text-sm text-accent hover:underline" href="/demo/emails">
            {messageTranslate("email.preview.back")}
          </a>
        </header>

        <dl class="grid gap-x-6 gap-y-2 rounded-control border border-border-subtle bg-background px-3 py-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt class="text-muted-foreground">{messageTranslate("email.preview.recipient")}</dt>
          <dd class="font-mono">{props.fixture.recipient}</dd>
          <dt class="text-muted-foreground">{messageTranslate("email.preview.subject")}</dt>
          <dd>{props.fixture.message.subject}</dd>
        </dl>

        <div class="grid items-start gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <section class="overflow-hidden rounded-panel border border-border-subtle bg-background">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border-subtle px-3 py-2">
              <h2 class="text-sm font-semibold">{messageTranslate("email.preview.html")}</h2>
              <p class="text-xs text-muted-foreground">{messageTranslate("email.preview.isolated")}</p>
            </div>
            <iframe
              class="h-[480px] w-full bg-white sm:h-[600px] xl:h-[680px]"
              sandbox=""
              referrerpolicy="no-referrer"
              srcdoc={props.fixture.message.html}
              title={`${messageTranslate(props.fixture.titleKey)} — ${messageTranslate("email.preview.html")}`}
            />
          </section>
          <section class="overflow-hidden rounded-panel border border-border-subtle bg-background">
            <h2 class="border-b border-border-subtle px-3 py-2 text-sm font-semibold">
              {messageTranslate("email.preview.text")}
            </h2>
            <pre class="whitespace-pre-wrap break-words p-3 font-sans text-sm text-muted-foreground">
              {props.fixture.message.text}
            </pre>
          </section>
        </div>
      </div>
    </div>
  )
}

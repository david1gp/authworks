import { Match, Switch } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { DemoPageFrame } from "../../demo/ui/DemoPageFrame.js"
import { EmailDemoDirectory } from "./EmailDemoDirectory.js"
import { EmailPreviewPage } from "./EmailPreviewPage.js"
import type { emailDemoAppStateCreate } from "./emailDemoAppStateCreate.js"

type EmailDemoState = ReturnType<typeof emailDemoAppStateCreate>

export function EmailDemoScreen(props: { state: EmailDemoState }) {
  return (
    <DemoPageFrame title={props.state.isDirectory() ? messageTranslate("email.directory.title") : undefined}>
      <Switch
        fallback={
          <section class="mx-auto w-full max-w-md rounded-panel border border-border-subtle bg-background p-6 text-center">
            <h1 class="text-base font-semibold">{messageTranslate("email.preview.notFound")}</h1>
            <a class="mt-3 inline-block text-sm text-accent hover:underline" href="/demo/emails">
              {messageTranslate("email.preview.back")}
            </a>
          </section>
        }
      >
        <Match when={props.state.isDirectory()}>
          <EmailDemoDirectory />
        </Match>
        <Match when={props.state.fixture()}>{(fixture) => <EmailPreviewPage fixture={fixture()} />}</Match>
      </Switch>
    </DemoPageFrame>
  )
}

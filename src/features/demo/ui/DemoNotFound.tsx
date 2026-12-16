import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { DemoPageFrame } from "./DemoPageFrame.js"

/** Catch-all for unknown `/demo/*` paths, with a way back to the hub. */
export function DemoNotFound() {
  return (
    <DemoPageFrame>
      <section class="mx-auto w-full max-w-md rounded-panel border border-border-subtle bg-background p-6 text-center">
        <h1 class="text-base font-semibold">{messageTranslate("shell.guard.pageNotFound")}</h1>
        <a class="mt-3 inline-block text-sm text-accent hover:underline" href="/demo">
          {messageTranslate("demo.nav.hub")}
        </a>
      </section>
    </DemoPageFrame>
  )
}

import { type JSX } from "@solidjs/web"
import { DemoHeader } from "./DemoHeader.js"

/** Full-width demo page: compact header bar over a surface canvas with a padded main region. */
export function DemoPageFrame(props: { readonly children: JSX.Element; readonly title?: string }) {
  return (
    <div class="min-h-dvh bg-surface text-foreground">
      <DemoHeader />
      <main class="grid gap-5 p-4 md:p-6">
        {props.title === undefined ? null : <h1 class="text-sm font-semibold lg:text-base">{props.title}</h1>}
        {props.children}
      </main>
    </div>
  )
}

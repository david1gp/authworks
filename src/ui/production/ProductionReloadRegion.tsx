import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { LoaderSpin4Square } from "#ui/static/loaders/LoaderSpin4Square.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"

/**
 * Keeps last-good content on screen during a refetch: dimmed, inert (no pointer or keyboard interaction), announced as
 * busy, with a small corner spinner that is absolutely positioned so it never shifts the layout.
 */
export function ProductionReloadRegion(props: { readonly children: JSX.Element; readonly reloading: boolean }) {
  return (
    <div
      aria-busy={props.reloading ? "true" : undefined}
      class="relative min-w-0"
      data-reloading={props.reloading ? "" : undefined}
    >
      <div
        class={classMerge("min-w-0 transition-opacity", props.reloading && "pointer-events-none opacity-60")}
        inert={props.reloading}
      >
        {props.children}
      </div>
      <Show when={props.reloading}>
        <span
          aria-label={messageTranslate("common.loading")}
          class="pointer-events-none absolute end-2 top-2 z-10 grid size-7 place-items-center rounded-full bg-surface shadow-panel"
          role="status"
        >
          <LoaderSpin4Square class="size-4 text-accent" />
        </span>
      </Show>
    </div>
  )
}
